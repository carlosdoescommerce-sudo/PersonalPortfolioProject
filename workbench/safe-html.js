"use strict";
// The only place in the workbench where text becomes part of the page.
//
// Every value is already cleaned by esc() before it gets here. This is the second lock. It reads
// the finished text and stops if it finds a tag, an attribute or a link that isn't on the list, so a
// forgotten esc() can't become a script. Browsers with Trusted Types refuse any other way in.
const SafeHtml = (() => {
  const TAGS = new Set("a article b br button circle details div fieldset figcaption figure form g h2 h3 header i img input label legend li line nav option p path pre rect section select small span strong summary svg table tbody td text textarea tfoot th thead title tr ul".split(" "));
  const ATTRIBUTES = new Set("alt aria-current aria-hidden aria-label aria-pressed checked class colspan cx cy d data-do data-label data-mark data-node data-v disabled fill font-family font-size font-weight for height hidden href id name open points r role rx scope selected src stroke stroke-dasharray stroke-width style tabindex text-anchor type value viewbox width x x1 x2 y y1 y2".split(" "));
  // Links stay inside the workbench or go to the FBI page it cites, the picture is its own mark, and a style can only place something.
  const RULES = {
    href: /^(?:#[\w-]*|[a-z]+\.html(?:[?#][^"]*)?|\.\.\/[\w./-]*|https:\/\/www\.fbi\.gov\/[\w./-]*)$/,
    src: /^mark\.svg$/,
    style: /^(?:(?:left|width|top|height):-?[\d.]+%;?)+$/,
    type: /^(?:button|checkbox|radio|submit|text)$/
  };
  // One pass, the way a browser reads it. Decoding twice would check different text from the text that runs.
  const plain = (v) => v.replace(/&(?:amp|quot|#39);/g, (code) => ({ "&amp;": "&", "&quot;": "\"", "&#39;": "'" })[code]);

  function check(html) {
    const stop = (why) => { throw new TypeError(`The page text was refused: ${why}`); };
    const TAG = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[a-zA-Z][\w-]*(?:="[^"<>]*")?)*)\s*\/?>/y;
    let at = html.indexOf("<");
    while (at !== -1) {
      TAG.lastIndex = at;
      const tag = TAG.exec(html);
      if (!tag) stop(`something that isn't a plain tag at character ${at}`);
      if (!TAGS.has(tag[2].toLowerCase())) stop(`<${tag[2]}> is not on the list`);
      for (const [, name, value] of tag[3].matchAll(/([a-zA-Z][\w-]*)(?:="([^"]*)")?/g)) {
        const key = name.toLowerCase();
        if (!ATTRIBUTES.has(key)) stop(`the attribute ${key} is not on the list`);
        if (RULES[key] && !RULES[key].test(plain(value || ""))) stop(`${key}="${value}" is not allowed`);
      }
      at = html.indexOf("<", TAG.lastIndex);
    }
    return html;
  }
  const policy = typeof trustedTypes === "undefined" ? { createHTML: check } : trustedTypes.createPolicy("casework", { createHTML: check });
  const set = (element, html) => { element.innerHTML = policy.createHTML(html); };
  return { check, set };
})();
if (typeof module !== "undefined" && module.exports) module.exports = SafeHtml;
