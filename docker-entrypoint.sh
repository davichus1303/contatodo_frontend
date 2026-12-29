#!/bin/sh
set -e

echo "Starting entrypoint script..."
echo "BACKEND_URL: ${BACKEND_URL:-not set}"
echo "BACKEND_UPSTREAM: ${BACKEND_UPSTREAM:-10.0.0.168:8080}"

# Generate runtime environment configuration
ENV_FILE="/usr/share/nginx/html/assets/env.js"
echo "Generating env.js at: $ENV_FILE"

cat > "$ENV_FILE" <<EOF
(function (window) {
    window['env'] = window['env'] || {};
    window['env'].BASE_URL = window['env'].BASE_URL || '${BACKEND_URL:-http://localhost:8080}';
    window['env'].SLASH = window['env'].SLASH || '/';
    window['env'].PRODUCTS = window['env'].PRODUCTS || 'products';
})(this);
EOF

echo "Generated env.js with BASE_URL: ${BACKEND_URL:-http://localhost:8080}"
echo "File contents:"
cat "$ENV_FILE"
echo "File permissions:"
ls -la "$ENV_FILE"

# Configure nginx upstream for split-instance deployment
NGINX_CONF="/etc/nginx/conf.d/default.conf"
BACKEND_UPSTREAM_VALUE="${BACKEND_UPSTREAM:-10.0.0.168:8080}"
echo "Configuring nginx upstream: $BACKEND_UPSTREAM_VALUE"
sed -i "s|__BACKEND_UPSTREAM__|${BACKEND_UPSTREAM_VALUE}|g" "$NGINX_CONF"

# Start Nginx
echo "Starting Nginx..."
exec nginx -g 'daemon off;'
