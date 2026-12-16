// The card engine's loader (#2728): the game's core in WebAssembly (Headless/CardEngine), for the card editor's page, the
// parity check under node (parity.mjs) and the wiki (#2729). `loadEngine(frameworkUrl)` takes the URL of the engine's
// _framework folder (http://... in a browser, file:///... under node) and answers its exports, every one JSON text in and
// out (Headless/CardText/CardEngineApi.cs says what each answers):
//   Learn(shippedPacksJson)  Catalogue()  ParsePack(file, text)  CardText(cardJson, starting, packCardsJson)
//   TraitText(traitJson, packCardsJson)  PackText(file, text, packCardsJson)  CardNames(cardsText)
// `version` (the wiki, #3236 slice 1: its manifest's commit) puts `?v=<version>` on dotnet.js and on every file the
// runtime fetches (dotnet.withResourceLoader), so a publish's engine never pairs with a cached older one; a browser
// only (under node the runtime reads files, which a query would break).
export async function loadEngine(frameworkUrl, version) {
  const base = frameworkUrl.endsWith('/') ? frameworkUrl : frameworkUrl + '/';
  const v = version ? `?v=${encodeURIComponent(version)}` : '';
  const { dotnet } = await import(base + 'dotnet.js' + v);
  const builder = v && typeof dotnet.withResourceLoader === 'function'
    ? dotnet.withResourceLoader((type, name, url) => url + (url.includes('?') ? '&' : '?') + v.slice(1)) : dotnet;
  const runtime = await builder.create();
  const exports = await runtime.getAssemblyExports('CardEngine.dll');
  return exports.Game.CardEngine.Engine;
}
