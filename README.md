# Skyfall RPG

![Foundry v13](https://img.shields.io/badge/foundry-v13-green) ![Foundry v14](https://img.shields.io/badge/foundry-v14-green)

Skyfall RPG é um jogo de Fantasia Trágica. Guildas de Aventureiros exploram o continente de Opath e as misteriosas Quedas em busca de Aetherium, tesouros e glória enquanto o mundo caminha em direção ao seu fim inexorável.

## Este fork

Fork de [Capycat-Games/skyfall-fvtt](https://github.com/Capycat-Games/skyfall-fvtt) com suporte ao
Foundry VTT v14 (e ainda compatível com o v13). Não é uma versão oficial da Capycat Games.

### Instalação

No Foundry: **Sistemas de Jogo → Instalar Sistema**, e cole no campo *URL do Manifesto*:

```
https://github.com/SergioSJS/skyfall-fvtt/releases/latest/download/system.json
```

O conteúdo (classes, legados, equipamentos, regras) vem do módulo **skyfall-core**, que é
distribuído à parte.

### Desenvolvimento

```bash
npm ci
npm run build          # gera dist/
```

Verificação num Foundry de verdade: `scripts/e2e/README.md`.

### Release

Publique uma release no GitHub com tag `release-X.Y.Z`. O workflow tira a versão da tag,
grava as URLs deste repositório no manifesto e anexa `system.json` e `skyfall.zip`.
