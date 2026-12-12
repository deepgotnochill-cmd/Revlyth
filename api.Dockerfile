FROM python:3.13-slim
WORKDIR /service
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home revlyth
COPY api api
USER revlyth
CMD ["uvicorn","api.main:app","--host","0.0.0.0","--port","8000","--no-proxy-headers"]

