FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --chmod=755 10-password.sh /docker-entrypoint.d/10-password.sh
COPY site /usr/share/nginx/html
EXPOSE 80
