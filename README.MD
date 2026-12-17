# AMMIS Moda — Tema Shopify

Código do tema Shopify da loja AMMIS Moda.

## Como funciona

A branch `main` está conectada ao tema **publicado** pela integração GitHub da Shopify, nos dois sentidos:

- push na `main` → atualiza a loja no ar;
- alteração no editor da Shopify → vira commit do `shopify[bot]` na `main`.

```text
Branch: main
Tema: ammis-moda/main (live)
ID do tema: 149120614502
```

## Dados da loja

```text
Domínio público: https://ammismoda.com.br
Domínio Shopify: 11yf2x-2c.myshopify.com
Painel: https://admin.shopify.com/store/11yf2x-2c
```

Na Shopify CLI, use sempre o domínio `11yf2x-2c.myshopify.com`.

## Fluxo de trabalho

1. Atualize antes de começar:

   ```bash
   git switch main
   git pull --ff-only origin main
   ```

2. Faça a alteração e revise:

   ```bash
   git status
   git diff
   ```

3. Crie um commit apenas com os arquivos da alteração:

   ```bash
   git add CAMINHO_DO_ARQUIVO
   git commit -m "fix: descrição objetiva"
   ```

4. Confira se o editor da Shopify gerou commits novos e publique:

   ```bash
   git pull --rebase origin main
   git push origin main
   ```

5. Confira o resultado na loja, no celular e no desktop.

## Cuidados

- Todo push na `main` vai para a loja publicada.
- Nunca use `git push --force` na `main`: isso pode apagar alterações feitas no editor da Shopify.
- O editor altera `config/settings_data.json`, `templates/*.json` e `sections/*.json`. Atualize a branch antes de mexer nesses arquivos.
- Evite `shopify theme push`, `publish` e `delete`. A publicação é feita pelo GitHub.
- Não salve senhas, tokens ou arquivos `.env` no repositório.

## Desfazer uma alteração

```bash
git revert HASH_DO_COMMIT
git push origin main
```

## Padrão de commits

`feat:` novidade · `fix:` correção · `style:` visual · `refactor:` reorganização · `docs:` documentação
