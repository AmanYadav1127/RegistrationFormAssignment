# Official PHP 8.3 with Apache web server
FROM php:8.3-apache

# Set working directory inside the Apache document root
WORKDIR /var/www/html

# Increase upload_max_filesize slightly above 2M so submit.php can return
# clean custom JSON validation messages when a user uploads a >2 MB image
RUN { \
      echo "upload_max_filesize = 5M"; \
      echo "post_max_size = 8M"; \
    } > /usr/local/etc/php/conf.d/uploads.ini

# Copy application source files into the container
COPY index.html style.css script.js submit.php /var/www/html/

# Ensure Apache can read all files
RUN chmod 644 /var/www/html/*

# Expose default HTTP port (Render overrides PORT dynamically at runtime)
EXPOSE 80

# Configure Apache to bind to Render's $PORT (defaults to 80 locally)
CMD ["sh", "-c", "sed -i \"s/Listen 80/Listen ${PORT:-80}/g\" /etc/apache2/ports.conf && sed -i \"s/<VirtualHost \\*:80>/<VirtualHost *:${PORT:-80}>/g\" /etc/apache2/sites-available/000-default.conf && apache2-foreground"]
