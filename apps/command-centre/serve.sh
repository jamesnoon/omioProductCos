#!/usr/bin/env bash
# Serve the ProductCOS dashboard locally
cd "$(dirname "$0")"
echo "ProductCOS Dashboard → http://localhost:8080"
python3 -m http.server 8080
