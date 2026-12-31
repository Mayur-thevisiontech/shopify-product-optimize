@echo off
title OptiProduct — Shopify Admin Dev Server
cd /d "%~dp0"
echo Starting OptiProduct inside Shopify Admin (design-test-amar-joshi.myshopify.com)...
echo Keep this window open while using OptiProduct in Shopify Admin.
echo.
shopify app dev --store design-test-amar-joshi.myshopify.com --skip-dependencies-installation
pause
