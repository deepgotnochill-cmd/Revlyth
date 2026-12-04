import unittest
import json
from unittest.mock import AsyncMock, MagicMock, patch

import httpx

from api.analyzer import Upstream, analyze, repository
from api.rag import chunks, explain, provider, requested_lines, direct_excerpts, explain_revision, semantic_excerpts


class RepositoryTests(unittest.TestCase):
    def test_normalization(self):
        self.assertEqual(repository(" https://github.com/Owner/Project.git/ "), "owner/project")

    def test_bad_urls(self):
        for address in ["http://github.com/a/b","https://github.com@evil.test/a/b","https://github.com:443/a/b",
                        "https://github.com/a/..","https://github.com/a/b?x=y","https://github.com/a/b/tree/main",
                        "https://github.com/a/%2e%2e","https://github.com.evil.test/a/b","file:///tmp/x"]:
            with self.subTest(address=address), self.assertRaises(ValueError):
                repository(address)

    def test_chunk_line_ranges(self):
        lines = [str(i) for i in range(100)]
        for start, end, body in chunks("\n".join(lines)):
            self.assertEqual(body.splitlines(), lines[start-1:end])


class ApiTests(unittest.IsolatedAsyncioTestCase):
    async def test_revision_pinning_and_counts(self):
        sha = "a"*40
        meta = {"full_name":"o/r","html_url":"https://github.com/o/r","private":False,
                "default_branch":"main","description":"Example","stargazers_count":12,"forks_count":2,
                "subscribers_count":1,"open_issues_count":3,"license":None,"archived":False,"pushed_at":None}
        responses = {"/repos/o/r":meta, "/repos/o/r/commits":[{"sha":sha,"commit":{"message":"A\nB","committer":{"date":"2026-01-01T00:00:00Z"}}}],
                     "/repos/o/r/languages":{"Python":32},"/repos/o/r/git/trees/"+sha:{"tree":[{"path":"README.md","type":"blob","size":3,"sha":"b"*40}],"truncated":False}}
        def transport(req):
            self.assertEqual(req.url.host,"api.github.com")
            return httpx.Response(200,json=responses[req.url.path])
        async with httpx.AsyncClient(transport=httpx.MockTransport(transport)) as client:
            report = await analyze(client,"o/r")
        self.assertEqual(report.commits[0].message,"A")
        self.assertEqual(report.files[0].path,"README.md")
        self.assertEqual(report.head,sha)
        self.assertEqual(report.watchers,1)
        with self.assertRaises(Upstream) as error:
            await explain(None,None,report,"README.md","Explain")
        self.assertEqual(error.exception.status,503)

    async def test_private_repo_rejected_before_contents(self):
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda r:httpx.Response(200,json={"private":True}))) as client:
            with self.assertRaises(Upstream) as error:
                await analyze(client,"o/r")
            self.assertEqual(error.exception.status,404)

    async def test_rate_limit(self):
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda r:httpx.Response(403))) as client:
            with self.assertRaises(Upstream) as error:
                await analyze(client,"o/r")
            self.assertEqual(error.exception.status,429)


    async def test_provider_errors_are_actionable_and_redacted(self):
        cases = [(401, {}, "API key"), (403, {}, "permissions"),
                 (429, {"code": "insufficient_quota"}, "API billing"),
                 (429, {}, "limited"), (503, {}, "temporarily")]
        for status, error, expected in cases:
            with self.subTest(status=status, expected=expected), patch.dict("os.environ", OPENAI_API_KEY="test"):
                response = httpx.Response(status, json={"error": {**error, "message": "private upstream data"}})
                async with httpx.AsyncClient(transport=httpx.MockTransport(lambda req: response)) as client:
                    with self.assertRaises(Upstream) as result:
                        await provider(client, "embeddings", {})
                self.assertIn(expected, result.exception.detail)
                self.assertNotIn("private upstream data", result.exception.detail)


class FocusTests(unittest.IsolatedAsyncioTestCase):
    def test_explicit_ranges(self):
        self.assertEqual(requested_lines("Explain lines 45–53"), (45, 53))
        self.assertEqual(requested_lines("Walk me through L7-L9"), (7, 9))
        self.assertEqual(requested_lines("What is line 12 doing?"), (12, 12))
        self.assertIsNone(requested_lines("Selected source excerpt: line 2"))
        self.assertIsNone(requested_lines("Explain version 3"))
        for bad in ["lines 20-12", "lines 1-101"]:
            with self.assertRaises(Upstream):
                requested_lines(bad)

    def test_direct_ranges_are_exact(self):
        source = "\r\n".join(str(i) for i in range(1, 101)) + "\r\n"
        self.assertEqual(direct_excerpts(source, requested_lines("lines 45–47")), [(45, 47, "45\n46\n47")])
        for query in ("line 0", "lines 0-1", "line 101", "lines 99-101"):
            with self.assertRaises(Upstream):
                direct_excerpts(source, requested_lines(query))

    async def test_direct_prompts_skip_embeddings_and_pin_excerpts(self):
        source = "module.exports = {\n  rules: {},\n};\n" + "// comment\n" * 1500
        for question in ("What does this file do, and which lines show its main responsibility?", "L1-L2"):
            with self.subTest(question=question), patch("api.rag.provider", new_callable=AsyncMock) as model:
                model.return_value = response("Lines 1–2 export settings.", [1, 1])
                result = await explain_revision(None, None, "org/repo", "abc", ".eslintrc.js",
                                                question, AsyncMock(return_value=source))
                model.assert_awaited_once()
                self.assertEqual(model.await_args.args[1], "chat/completions")
                self.assertEqual(len(result["sources"]), 1)
                ref = result["sources"][0]
                self.assertEqual(ref["excerpt"], "\n".join(source.splitlines()[ref["start"]-1:ref["end"]]))
                if question == "L1-L2":
                    self.assertEqual(ref["end"], 2)
                    self.assertTrue(ref["url"].endswith("/abc/.eslintrc.js#L1-L2"))

    async def test_invalid_answers_never_pass_citation_checks(self):
        for answer, ids in (("", [1]), ("Claim", []), ("Claim", [True]), ("Claim", [2]),
                            ("See L13", [1]), ("Lines 1–2", [1]), ("lines 1-90000000", [1])):
            with self.subTest(answer=answer, ids=ids), patch("api.rag.provider", return_value=response(answer, ids)):
                with self.assertRaises(Upstream) as error:
                    await explain_revision(None, None, "a/b", "abc", "a.py", "Explain line 1",
                                           AsyncMock(return_value="print(1)"))
                self.assertEqual(error.exception.status, 502)

    async def test_semantic_search_batches_new_chunks_and_reuses_the_index(self):
        for cached in [False, True]:
            pool = MagicMock()
            conn = pool.connection.return_value.__aenter__.return_value
            conn.transaction = MagicMock()
            conn.cursor = MagicMock()
            conn.execute.return_value.fetchone.return_value = (1,) if cached else None
            conn.execute.return_value.fetchall.return_value = [(1, 1, "body")]
            reader = AsyncMock(return_value="body")
            with patch("api.rag.embeddings", return_value=["query"] if cached else ["chunk", "query"]) as embed:
                result = await semantic_excerpts(None, pool, "a/b", "abc", "a.py", "question", reader)
                embed.assert_awaited_once_with(None, ["question"] if cached else ["body", "question"])
                self.assertEqual(reader.await_count, int(not cached))
                self.assertEqual(conn.execute.await_args.args[1], ("a/b", "abc", "a.py", "query"))
                self.assertEqual(result, [(1, 1, "body")])


def response(answer, ids):
    return {"choices": [{"message": {"content": json.dumps({"answer": answer, "citations": ids})}}]}


class ProviderTests(unittest.IsolatedAsyncioTestCase):
    async def test_retry_budget(self):
        for delay, code, second, count, expected in [
            ("0", "", 200, 2, 200), ("2", "", 429, 2, 429), ("60", "", 200, 1, 429),
            ("0", "insufficient_quota", 200, 1, 503), ("0", "billing_hard_limit_reached", 200, 1, 503)
        ]:
            with self.subTest(delay=delay, code=code, second=second), patch.dict("os.environ", OPENAI_API_KEY="test"), \
                    patch("api.rag.asyncio.sleep", new_callable=AsyncMock) as sleep:
                calls = []
                def handler(request):
                    calls.append(request)
                    return httpx.Response(429 if len(calls) == 1 else second, headers={"retry-after":delay},
                                          json={"error":{"code":code}})
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    try:
                        await provider(client, "chat/completions", {})
                        status = 200
                    except Upstream as exc:
                        status = exc.status
                self.assertEqual(status, expected)
                self.assertEqual(len(calls), count)
                self.assertEqual(sleep.await_count, count-1)
