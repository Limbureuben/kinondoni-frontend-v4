# Dockploy deployment

Deploy this directory as a Dockerfile application.

## Dockploy settings

- Build context: `.`
- Dockerfile: `Dockerfile`
- Container port: `80`
- Health-check path: `/health`

Before deploying, set the public Django API URL in
`src/environments/environment.prod.ts`. Angular embeds this value during the
image build, so changing a container environment variable after the build will
not change it.

The Nginx configuration serves Angular routes through `index.html`, prevents
stale HTML caching, and caches fingerprinted static assets.

## Local Docker test

```sh
docker build -t kinondoni-frontend .
docker run --rm -p 4200:80 kinondoni-frontend
```

Open <http://localhost:4200> and verify the health endpoint at
<http://localhost:4200/health>.
