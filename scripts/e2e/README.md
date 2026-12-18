# Verificação num Foundry de verdade

Sobe um Foundry descartável (User Data próprio, cópia da sua licença) com o `dist/`
symlinkado e dirige com Playwright. Pega o que build não pega: erro de boot, ficha que
não renderiza, API depreciada, efeito que não aplica.

## Subir o servidor

```bash
npm run build
DATA=/tmp/fvtt14        # um por versão; nunca abra o mesmo mundo no v13 e no v14
mkdir -p "$DATA/Data/systems" "$DATA/Config" "$DATA/Data/worlds/teste"
cp "$HOME/Library/Application Support/FoundryVTT/Config/license.json" "$DATA/Config/"
ln -sfn "$PWD/dist" "$DATA/Data/systems/skyfall"
echo '{"id":"teste","title":"Teste","system":"skyfall","coreVersion":"14.363","systemVersion":"1.0.1"}' \
  > "$DATA/Data/worlds/teste/world.json"

# v14 exige Node 24; a entrada é main.mjs
node "/Applications/Foundry Virtual Tabletop-14.app/Contents/Resources/app/main.mjs" \
  --dataPath="$DATA" --port=30099 --world=teste --noupnp --noupdate
# v13: Node 20+, entrada main.js, outra porta e outro DATA
```

Espere `Launching World | Complete` no log.

## Rodar

```bash
npm run e2e:sondar -- http://localhost:30099 /tmp     # cria um documento de cada tipo, usa, rola, lista erros
npm run e2e:prints -- http://localhost:30099 /tmp     # prints das telas principais (rode depois da sonda)
node scripts/e2e/avaliar.mjs http://localhost:30099 'return game.release.generation'
```

A sonda apaga atores, itens e mensagens do mundo de teste a cada rodada. Use só no
mundo descartável.
