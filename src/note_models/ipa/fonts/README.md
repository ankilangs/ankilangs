Noto Serif (SIL Open Font License, see LICENSE.txt), only with the letters for IPA and European languages. It is part
of all decks with IPA, because many devices put the tilde of /ɛ̃/ in the wrong place. Made from the npm package
`@expo-google-fonts/noto-serif` 0.4.2:

```bash
pyftsubset NotoSerif_400Regular.ttf --layout-features='*' --flavor=woff2 --output-file=_al_ipa_regular.woff2 \
  --unicodes='U+0020-007E,U+00A0-017F,U+01CD-01DC,U+0250-02FF,U+0300-036F,U+03B2,U+03B8,U+03C7,U+1EBC-1EBD,U+2013-2026,U+203F'
```

Give a changed file a new name: Anki does not replace a media file that has other content.

`tests/ipa/test_font.py` checks that the font has all signs of the data.
