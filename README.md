# Monitor de Concursos AM (TJ-AM, CGE-AM e TCE-AM)

Bot automatizado em Node.js + TypeScript para monitorar novidades sobre os concursos do **TJ-AM**, **CGE-AM** e **TCE-AM**, enviando alertas no **Telegram** e rodando gratuitamente no **GitHub Actions** às **09h e 18h (horário de Manaus / UTC-4)**.

## O que foi corrigido/aprimorado em relação ao MVP original

- **Portal do TJ-AM incluído**: monitora `tjam.jus.br/index.php/concursos-publicos` além de CGE-AM e TCE-AM.
- **Diff por links e PDFs**: compara novos links dentro da área principal de conteúdo, reduzindo falsos positivos por alterações cosméticas de página.
- **Escape HTML no Telegram**: sanitiza `&`, `<`, `>`, `"` e `'` antes de enviar com `parse_mode: "HTML"`.
- **Resiliência e persistência segura**: `try/catch` individual por fonte, timeouts via `AbortSignal.timeout(20000)` e salvamento garantido em `finally` apenas para itens realmente enviados.
- **Deduplicação de títulos**: normaliza títulos do Google News para evitar alertas repetidos do mesmo assunto em portais diferentes.
- **Modo `--init` e `--dry-run`**: permite popular `state.json` sem spam inicial e testar localmente sem enviar mensagens.
- **Filtro opcional com Gemini API (`@google/genai`)**: classifica notícias via Interactions API (`gemini-3.5-flash-lite`) para barrar clickbaits quando `GEMINI_API_KEY` estiver definida.

## Pré-requisitos

- Node.js 22+
- Um bot e Chat ID no Telegram:
  1. Crie o bot com [@BotFather](https://t.me/BotFather) (`/newbot`) para obter o `TELEGRAM_BOT_TOKEN`.
  2. Envie uma mensagem para o seu bot e acesse `https://api.telegram.org/bot<SEU_TOKEN>/getUpdates` para descobrir o `TELEGRAM_CHAT_ID`.

## Uso local

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie `.env.example` para `.env` e preencha suas variáveis:
   ```bash
   cp .env.example .env
   ```
3. Comandos disponíveis:
   - `npm run dry-run` — simula a execução exibindo os alertas no terminal sem enviar para o Telegram nem alterar `state.json`.
   - `npm run init` — registra as notícias e snapshots atuais em `state.json` sem enviar alertas (ideal para a primeira execução).
   - `npm start` — executa o monitoramento completo e envia alertas reais.
   - `npm run typecheck` — valida os tipos TypeScript (`tsc --noEmit`).
   - `npm test` — executa os testes unitários.

## Configuração no GitHub Actions

1. Crie um repositório no GitHub e envie os arquivos do projeto (incluindo `package-lock.json` e `state.json`).
2. Em **Settings → Secrets and variables → Actions**, cadastre os secrets:
   - `TELEGRAM_BOT_TOKEN` (obrigatório)
   - `TELEGRAM_CHAT_ID` (obrigatório)
   - `GEMINI_API_KEY` (opcional, ativa o filtro anti-clickbait com IA)
3. Em **Actions → Monitor Concursos AM → Run workflow**, você pode rodar a primeira execução com `init_mode = true` para evitar uma rajada de notícias antigas.
4. Em **Settings → Actions → General → Workflow permissions**, confirme que a opção **Read and write permissions** está habilitada para que o workflow possa atualizar `state.json`.
