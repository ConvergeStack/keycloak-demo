FROM denoland/deno:latest

WORKDIR /app

# Copy app files
COPY server.ts .
COPY index.html .

# Deno cache
RUN deno cache server.ts

# Expose port
EXPOSE 3006

# Run Deno server
CMD ["deno", "run", "--allow-net", "--allow-read", "--allow-env", "server.ts"]
