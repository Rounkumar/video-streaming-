# Base image
FROM node:18

# Working directory
WORKDIR /app

# Package copy
COPY package*.json ./

# Install dependencies
RUN npm install

# Project copy
COPY . .

# Uploads folder ensure
RUN mkdir -p server/uploads

# Port expose
EXPOSE 5000

# Start server
CMD ["node", "server/server.js"]