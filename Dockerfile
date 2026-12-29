# One container with the API and the built frontend. See "Deploying" in the README.

FROM node:24 AS frontend
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# The app and API share an address here.
ENV VITE_API_URL=/api
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src
COPY backend-dotnet/Booking.Api/Booking.Api.csproj backend-dotnet/Booking.Api/
RUN dotnet restore backend-dotnet/Booking.Api/Booking.Api.csproj
COPY backend-dotnet/Booking.Api/ backend-dotnet/Booking.Api/
COPY db/ db/
RUN dotnet publish backend-dotnet/Booking.Api/Booking.Api.csproj -c Release -o /out --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /out ./
COPY --from=frontend /src/dist ./wwwroot
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Booking.Api.dll"]
