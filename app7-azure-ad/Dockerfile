FROM denoland/deno:latest

WORKDIR /app

COPY server.ts .
COPY index.html .

RUN deno cache server.ts

EXPOSE 3007

CMD ["deno", "run", "--allow-net", "--allow-read", "--allow-env", "server.ts"]
