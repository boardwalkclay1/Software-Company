# Payhip checkout links

Edit `public/data/payhip-links.json` to add the HTTPS Payhip product or checkout
URL for each catalog ID. Leave a value empty until the product is ready to sell.
The links appear on the corresponding `/landing.html?id=...` page; Go-Store's
product page uses the same file. Do not put Payhip secret keys in this file.

These are checkout links only: they do not restrict access to the publicly
served apps or verify purchases. Paid access requires server-side verification
and protected asset delivery. Sales entries are managed through the existing
sales API and are not automatically imported from Payhip.
