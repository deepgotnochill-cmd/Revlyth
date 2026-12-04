import json
import unittest
from unittest.mock import AsyncMock, patch

from pydantic import ValidationError

from api.analyzer import Upstream
from api.rag import explain_revision, named_symbol, symbol_excerpts
from api.trace import Span, explain_trace, format_findings, validate_scope


class TraceTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.spans = [Span(path="app.py", start=1, end=2), Span(path="lib/util.py", start=2, end=3)]
        self.files = {"app.py": "from .lib.util import twice\r\nprint(twice(3))\r\n",
                      "lib/util.py": "# helper\ndef twice(x):\n    return x * 2\n"}

    async def test_one_request_for_two_files_with_exact_links(self):
        answer = {"findings": [{"text": "The caller passes 3 to twice.", "citations": [1]},
                               {"text": "The helper doubles its argument.", "citations": [2]}]}
        reader = AsyncMock(side_effect=self.files.get)
        with patch("api.trace.provider", return_value={"choices": [{"message": {"content": json.dumps(answer)}}]}) as model:
            response = await explain_trace(None, "org/repo", "abc", "app.py", "Trace twice", self.spans, reader)
        model.assert_awaited_once()
        self.assertEqual(reader.await_count, 2)
        self.assertEqual(response["sources"][0]["excerpt"], self.files["app.py"].replace("\r\n", "\n").rstrip())
        self.assertEqual(response["sources"][1]["url"], "https://github.com/org/repo/blob/abc/lib/util.py#L2-L3")
        self.assertTrue(response["answer"].endswith("[2]"))
        evidence = json.loads(model.await_args.args[2]["messages"][1]["content"])["excerpts"]
        self.assertEqual(evidence[1]["path"], "lib/util.py")
        self.assertEqual(evidence[1]["start"], 2)

    def test_bad_scope(self):
        for path in ("../a.py", "/a.py", "folder/../app.py", "app.exe"):
            with self.assertRaises(ValidationError):
                Span(path=path, start=1, end=2)
        for first, last in ((1,101),(True,3),(0,4),(3,2)):
            with self.assertRaises(ValidationError):
                Span(path="a.py", start=first, end=last)
        for spans in (self.spans[:1],self.spans[::-1],self.spans*2):
            with self.assertRaises(Upstream):
                validate_scope("app.py", spans)

    def test_every_finding_and_file_must_be_supported(self):
        refs = [s.model_dump() for s in self.spans]
        for ids, text in (([], "a"),([1], "b"),([True,2], "c"),([1,3], "d"),([1,2], "See L777"),
                          ([1,2], "see [9]"),([1,2], "")):
            with self.assertRaises(ValueError):
                format_findings({"findings":[{"text":text,"citations":ids}]},refs)

    async def test_over_budget_or_missing_excerpt_never_reaches_model(self):
        for text in ("", "x"*12001, "\0"):
            with patch("api.trace.provider") as model, self.assertRaises(Upstream):
                await explain_trace(None, "a/b", "sha", "app.py", "Explain", self.spans,
                                    AsyncMock(return_value=text+"\n"+text+"\n"+text))
            model.assert_not_awaited()

    def test_named_symbol(self):
        self.assertEqual(named_symbol("What does `foo` do?"), "foo")
        self.assertEqual(named_symbol("Where is parseInput called?"), "parseInput")
        self.assertIsNone(named_symbol("Explain this file"))
        source = "# parseInput\nparseInputExtra()\n" + "\n"*40 + "def parseInput(x):\n    return x"
        self.assertEqual(len(symbol_excerpts(source, "parseInput")), 1)
        self.assertEqual(symbol_excerpts(source, "parseInput")[0][0], 41)

    async def test_symbol_uses_direct_source_and_skips_vector_query(self):
        model_reply = {"choices":[{"message":{"content":json.dumps({"answer":"Doubles x.", "citations":[1]})}}]}
        with patch("api.rag.provider", return_value=model_reply) as model:
            response = await explain_revision(None, None, "a/b", "abc", "lib/util.py","Explain twice()",
                                              AsyncMock(return_value=self.files["lib/util.py"]))
        model.assert_awaited_once()
        self.assertIn("def twice",response["sources"][0]["excerpt"])
