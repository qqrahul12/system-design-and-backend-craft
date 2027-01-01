FROM postgres:16-alpine
RUN apk add --no-cache curl
COPY backup.sh /usr/local/bin/backup
ENTRYPOINT ["backup"]
CMD ["daily"]
