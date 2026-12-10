# Northstar iPhone App

A static, installable iPhone web app for local market-data research.

## Install on iPhone
1. Open the deployed HTTPS site in Safari.
2. Tap Share.
3. Choose **Add to Home Screen**.
4. Enable **Open as Web App**, then tap Add.

## What it does
- Imports dated OHLCV CSV files and validates dates, duplicate timestamps, and price fields.
- Runs deterministic EMA20/EMA50/SMA200 trend, 20-bar Donchian breakout, RSI(2) regime-filtered reversion, and ATR(14) calculations locally in the browser.
- Requires at least 200 valid bars.
- Keeps imported data in page memory for the current session; reloading or closing clears it.

## Important limitations
This is a research-only prototype. It does not provide live market data, calibrated probabilities, broker connectivity, account synchronization, position sizing, or order execution. CSV source identity, freshness, interval, and bar completion are not independently verified. iOS may suspend background work, so keep the app open while using it.

Do not enter or store brokerage passwords, session tokens, or API secrets in this app.