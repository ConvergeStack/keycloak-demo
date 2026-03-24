FROM denoland/deno:latest

WORKDIR /app

COPY server.ts .
COPY index.html .

# Cache dependencies (none external — pure std Deno)
RUN deno cache server.ts

EXPOSE 3003

CMD ["deno", "run", "--allow-net", "--allow-read", "--allow-env", "server.ts"]
