const express = require('express');
const path = require('path');
const cors = require('cors');
const puppeteer = require('puppeteer'); // Full Puppeteer with bundled Chromium
const puppeteerExtra = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');

puppeteerExtra.use(StealthPlugin());

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname)));
app.use(cors());

app.post('/scrape', async (req, res) => {
    const { url } = req.body;
    if (!url) return res.json({ error: 'URL is required' });

    try {
        const browser = await puppeteerExtra.launch({
            headless: true,
            executablePath: puppeteer.executablePath(), // ensure bundled Chromium is used
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--disable-accelerated-2d-canvas'
            ]
        });

        const page = await browser.newPage();
        await page.goto(url, { waitUntil: 'networkidle0' });

        // Wait for images
        await page.waitForSelector('img', { timeout: 15000 }).catch(() => {});

        // Scroll to load lazy images
        await page.evaluate(async () => {
            await new Promise(resolve => {
                let totalHeight = 0;
                const distance = 100;
                const timer = setInterval(() => {
                    window.scrollBy(0, distance);
                    totalHeight += distance;
                    if (totalHeight >= document.body.scrollHeight) {
                        clearInterval(timer);
                        resolve();
                    }
                }, 100);
            });
        });

        // Extract image URLs
        const images = await page.evaluate(() => {
            const imgs = Array.from(document.querySelectorAll('img'));
            if (!imgs.length) return ["no image found"];
            return imgs.map(img => {
                const src = img.src;
                return src && src.startsWith('http') ? src : "no image found";
            });
        });

        await browser.close();
        res.json({ images });

    } catch (err) {
        console.error('Puppeteer error:', err);
        res.json({ error: 'Failed to scrape the menu. Check server logs.' });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Render port
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
