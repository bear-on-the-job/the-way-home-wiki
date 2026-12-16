// The card engine's loader (#2728): the game's core in WebAssembly (Headless/CardEngine), for the card editor's page, the
// parity check under node (parity.mjs) and the wiki (#2729). `loadEngine(frameworkUrl)` takes the URL of the engine's
// _framework folder (http://... in a browser, file:///... under node) and answers its exports, every one JSON text in and
// out (Headless/CardText/CardEngineApi.cs says what each answers):
//   Learn(shippedPacksJson)  Catalogue()  ParsePack(file, text)  CardText(cardJson, starting, packCardsJson)
//   TraitText(traitJson, packCardsJson)  PackText(file, text, packCardsJson)  CardNames(cardsText)
export async function loadEngine(frameworkUrl) {
  const base = frameworkUrl.endsWith('/') ? frameworkUrl : frameworkUrl + '/';
  const { dotnet } = await import(base + 'dotnet.js');
  const runtime = await dotnet.create();
  const exports = await runtime.getAssemblyExports('CardEngine.dll');
  return exports.Game.CardEngine.Engine;
}
