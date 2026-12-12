# EngApp

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 18.0.2.

## Development server

Run `npm start` for a dev server. Navigate to `http://localhost:4200/`. To use less CPU and memory, `npm start` limits the build to one worker and Node to about 2 GB, and turns off live reload (refresh the page with F5 after saving); see `scripts/start.mjs`. Extra options go to `ng serve` (`npm start -- --port 4300`). `npm run start:full` runs plain `ng serve` with automatic reload.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

### Produção (Cloudflare Pages)

- Comando de build: `npm run build:cloudflare`; diretório de saída: `dist/eng-app/browser` (o `wrangler.toml` já diz isso). A versão do Node vem do `.nvmrc` (22).
- O endereço do manifold-api vai no bundle: o build grava em `src/environments/environment.ts` o valor da variável de build `MANIFOLD_API_URL` (por exemplo `https://manifold-api-production.up.railway.app`) e recusa endereços que não sejam `https` (`scripts/set-manifold-url.mjs`). Sem a variável, usa o que estiver gravado no `environment.ts`.
- O domínio do Pages (`https://eng-app.pages.dev`, ou um domínio próprio) precisa estar em `DJANGO_CORS_ALLOWED_ORIGINS` do manifold-api.
- Passo a passo da estrutura toda: `docs/deploy.md` do manifold-api.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Testes e lint

```bash
npm ci
npm run lint                # ESLint (angular-eslint)
npm test -- --watch=false   # Karma + Jasmine no Firefox headless
npm run build
```

O CI (`.github/workflows/ci.yml`) roda esses mesmos passos a cada push na `main` e em pull requests. Os testes unitários usam respostas simuladas (`HttpTestingController`), sem acessar as APIs.

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
