#!/bin/sh
# Entrypoint de producción (Railway):
# Los volúmenes de Railway se montan con dueño root y eso NO es configurable
# (docs.railway.com/volumes). El proceso arranca como root solo para ceder
# /data al usuario node (uid 1000) y luego baja privilegios antes de exec.
# Si setpriv no existiera en la imagen, cae a correr como root — el deploy
# jamás falla por este script.
mkdir -p /data 2>/dev/null || true
chown -R 1000:1000 /data 2>/dev/null || true
if command -v setpriv >/dev/null 2>&1; then
  exec setpriv --reuid=1000 --regid=1000 --clear-groups node dist/index.js
fi
exec node dist/index.js
