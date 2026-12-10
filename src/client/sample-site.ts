// A stand-in website for the settings preview: grey blocks shaped like a
// company homepage, with the real widget script loaded into it.
//
// It is a page of its own, rendered in an iframe, so the widget's fixed
// positioning, its phone layout and its stacking all behave exactly as they do
// on a customer's site, sized to the frame rather than to the dashboard.
//
// The colours are raw greys on purpose. This is a mock of somebody else's
// website, not a screen of this app, so the design tokens do not apply; the
// file is listed in .design-lint-ignore for that reason.

export function sampleSite(scriptSrc: string): string {
  const card = `<div class="card"><div class="img"></div><div class="line w70"></div><div class="line w90"></div><div class="line w50"></div></div>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  *{box-sizing:border-box}
  html{scrollbar-width:none}
  html::-webkit-scrollbar{display:none}
  body{margin:0;font-family:system-ui,sans-serif;background:#ffffff;color:#18181b}
  .nav{display:flex;align-items:center;gap:24px;padding:20px 40px;border-bottom:1px solid #f0f0f1}
  .logo{width:96px;height:22px;border-radius:6px;background:#d4d4d8}
  .links{display:flex;gap:20px;margin-left:auto}
  .links span{width:56px;height:10px;border-radius:5px;background:#e4e4e7}
  .hero{padding:72px 40px 56px;max-width:760px}
  .h1{height:34px;border-radius:8px;background:#d4d4d8;margin-bottom:14px}
  .h1.w60{width:60%}
  .line{height:12px;border-radius:6px;background:#e4e4e7;margin-top:10px}
  .w50{width:50%}.w70{width:70%}.w90{width:90%}
  .cta{width:148px;height:42px;border-radius:10px;background:#a1a1aa;margin-top:28px}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;padding:0 40px 80px}
  .card{border:1px solid #f0f0f1;border-radius:14px;padding:16px}
  .img{height:120px;border-radius:10px;background:#f4f4f5;margin-bottom:6px}
  @media (max-width:640px){
    .nav{padding:16px 20px}
    .links{display:none}
    .hero{padding:40px 20px 32px}
    .grid{grid-template-columns:1fr;padding:0 20px 60px}
  }
</style>
</head>
<body>
  <div class="nav" aria-hidden="true"><div class="logo"></div><div class="links"><span></span><span></span><span></span><span></span></div></div>
  <div class="hero" aria-hidden="true"><div class="h1"></div><div class="h1 w60"></div><div class="line w90"></div><div class="line w70"></div><div class="cta"></div></div>
  <div class="grid" aria-hidden="true">${card}${card}${card}${card}${card}${card}</div>
  <script src="${scriptSrc.replace(/"/g, "&quot;")}" data-preview async></script>
</body>
</html>`;
}
