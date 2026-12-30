# syntax=docker/dockerfile:1
# WooHost image: nginx + PHP-FPM + WordPress + WooCommerce + SQLite (PDO)
# PHP version is selectable per site via Wrangler `build_vars: { PHP_VERSION: "8.x" }`.
ARG PHP_VERSION=8.3
FROM php:${PHP_VERSION}-fpm-bookworm

ENV DEBIAN_FRONTEND=noninteractive

# --- System packages + PHP extensions ---------------------------------------
# pdo_sqlite and sqlite3 are compiled into the official php:* image by default
# (config0.m4 / --with-sqlite3=/usr), so they must NOT be passed to
# docker-php-ext-install (that runs phpize, which requires config.m4).
RUN apt-get update && apt-get install -y --no-install-recommends \
        nginx \
        libsqlite3-dev \
        libxml2-dev \
        libzip-dev \
        libpng-dev \
        libjpeg62-turbo-dev \
        libfreetype6-dev \
        libicu-dev \
        libonig-dev \
        libmagickwand-dev \
        pkg-config \
        unzip zip rsync \
        sqlite3 \
        curl \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" \
        mysqli gd intl mbstring xml zip bcmath exif sockets pcntl opcache \
    && pecl install imagick \
    && docker-php-ext-enable imagick \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/* /tmp/pear

# --- WP-CLI ------------------------------------------------------------------
RUN curl -fsSL -o /usr/local/bin/wp https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar \
    && chmod +x /usr/local/bin/wp

# --- WordPress core (baked in so first boot is fast) -------------------------
WORKDIR /var/www/html
RUN curl -fsSL https://wordpress.org/latest.tar.gz -o /tmp/wp.tar.gz \
    && tar xzf /tmp/wp.tar.gz --strip-components=1 -C /var/www/html \
    && rm /tmp/wp.tar.gz

# --- Plugins baked into the image: SQLite driver + WooCommerce ---------------
RUN mkdir -p wp-content/plugins \
    && curl -fsSL https://downloads.wordpress.org/plugin/sqlite-database-integration.latest-stable.zip -o /tmp/sqlite.zip \
    && unzip -q /tmp/sqlite.zip -d wp-content/plugins \
    && curl -fsSL https://downloads.wordpress.org/plugin/woocommerce.latest-stable.zip -o /tmp/wc.zip \
    && unzip -q /tmp/wc.zip -d wp-content/plugins \
    && rm -f /tmp/sqlite.zip /tmp/wc.zip

# --- App config ---------------------------------------------------------------
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/php.ini /usr/local/etc/php/conf.d/99-app.ini
COPY docker/proxy-fix.php /var/www/html/proxy-fix.php
COPY docker/agent.php /var/www/html/__woohost-agent.php
COPY docker/mu-plugins/ /var/www/html/wp-content/mu-plugins/
COPY docker/mu-plugins/ /usr/local/share/woohost/mu-plugins/
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
COPY docker/deploy.sh /usr/local/bin/woohost-deploy
COPY docker/restore.sh /usr/local/bin/woohost-restore
COPY docker/mysql2sqlite.php /usr/local/bin/woohost-mysql2sqlite

RUN chmod +x /usr/local/bin/entrypoint.sh /usr/local/bin/woohost-deploy /usr/local/bin/woohost-restore /usr/local/bin/woohost-mysql2sqlite \
    && rm -f /etc/nginx/sites-enabled/default \
    && mkdir -p /var/www/html/wp-content/database /var/log/woohost \
    && chown -R www-data:www-data /var/www/html /var/log/woohost

EXPOSE 80
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
