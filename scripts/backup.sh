#!/bin/sh
set -eu
umask 077

mkdir -p /backups
chmod 700 /backups
stamp=$(date -u +%Y-%m-%d)
database="/backups/aig-db-$stamp.dump"
photos="/backups/aig-uploads-$stamp.tar.gz"
database_tmp="$database.tmp"
photos_tmp="$photos.tmp"
trap 'rm -f "$database_tmp" "$photos_tmp"' EXIT HUP INT TERM

pg_dump -h db -U aig -d aig -Fc > "$database_tmp"
pg_restore -l "$database_tmp" > /dev/null
tar -czf "$photos_tmp" -C /data uploads
gzip -t "$photos_tmp"
mv "$database_tmp" "$database"
mv "$photos_tmp" "$photos"

find /backups -maxdepth 1 -type f \( -name 'aig-db-????-??-??.dump' -o -name 'aig-uploads-????-??-??.tar.gz' \) -mtime +6 -delete
echo "Backup de $stamp concluído"
