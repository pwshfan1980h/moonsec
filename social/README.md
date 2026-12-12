# Link preview

`metadata.json` supplies the title, description, canonical URL and alt text. The editable artwork consists of `card.html` and `gameplay.png`.

To update the art, replace the screenshot and capture `card.html` in Chromium at 1200 × 630 with a device scale of 1. Save the result as `preview.png`.

`npm run build` invokes `python3 tools/prepare_social.py dist` to validate the card and add the Open Graph and Twitter metadata to the built page. Check `/moonsec/preview.png` on the preview server. After deployment, chat apps may continue to show a cached image.
