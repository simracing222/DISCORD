FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# sqlite3 needs to compile a native module if no prebuilt binary matches
# this platform — install build tools, install deps, then remove the
# tools again to keep the final image small.
RUN apk add --no-cache --virtual .build-deps python3 make g++ \
    && npm install --production \
    && apk del .build-deps

# Copy bot files
COPY . .

# Create data + logs directories (data holds the sqlite db)
RUN mkdir -p data logs

# Run the bot
CMD ["npm", "start"]
