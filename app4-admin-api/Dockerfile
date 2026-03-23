FROM denoland/deno:alpine

WORKDIR /app

# Copy server first so the layer is cached independently of HTML/CSS edits
COPY server.ts ./

# Static files — overridden by volume mounts in development so a rebuild
# is only needed when server.ts changes, not when editing the UI.
COPY index.html ./
COPY style.css  ./

EXPOSE 3004

# --allow-net   : HTTP server + outbound calls to Keycloak
# --allow-read=.: serve static files from the working directory
# --allow-env   : read KEYCLOAK_URL environment variable
CMD ["deno", "run", "--allow-net", "--allow-read=.", "--allow-env", "server.ts"]
