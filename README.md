# Traefik plugin for GeoIP

[Traefik](https://doc.traefik.io/traefik/) plugin 
that registers a custom middleware 
for getting data from 
[MaxMind GeoIP databases](https://www.maxmind.com/en/geoip2-services-and-databases) 
and pass it downstream via HTTP request headers.

Highly dynamically configurable, with ASN, City and Country data

Supports both 
[GeoIP2](https://www.maxmind.com/en/geoip2-databases) 
and 
[GeoLite2](https://dev.maxmind.com/geoip/geolite2-free-geolocation-data) databases.

## Installation 


### Docker Compose

Simple example to run in docker compose with auto download maxmind database

docker-compose.yaml
```yaml
services:

  traefik:
    image: "traefik:v3.2"
    container_name: "traefik"
    restart: unless-stopped
    command:
      #- "--log.level=DEBUG"
      - "--api.insecure=true"
      - "--providers.docker=true"
      - "--providers.docker.exposedbydefault=false"
      - "--entryPoints.web.address=:80"
      - "--experimental.localPlugins.traefikgeoip.moduleName=github.com/aldy505/traefik-plugin-geoip"
    ports:
      - "80:80"
      - "8080:8080"
    volumes:
      - "/var/run/docker.sock:/var/run/docker.sock:ro"
      - "../.:/plugins-local/src/github.com/aldy505/traefik-plugin-geoip"
      - geoipupdate_data:/usr/share/GeoIP
    networks:
      - traefikgeoip_example

  whoami:
    image: "traefik/whoami"
    container_name: "traefik-whoami"
    restart: unless-stopped
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.whoami.rule=Host(`localhost`)"
      - "traefik.http.routers.whoami.entrypoints=web"
      - "traefik.http.middlewares.traefikgeoip.plugin.traefikgeoip.cityDbPath=/usr/share/GeoIP/GeoLite2-City.mmdb"
      - "traefik.http.middlewares.traefikgeoip.plugin.traefikgeoip.asnDbPath=/usr/share/GeoIP/GeoLite2-ASN.mmdb"
      - "traefik.http.middlewares.traefikgeoip.plugin.traefikgeoip.lightMode=true"
      - "traefik.http.middlewares.traefikgeoip.plugin.traefikgeoip.ipHeader=X-IP"
      - "traefik.http.middlewares.traefikgeoip.plugin.traefikgeoip.iso88591=true"
      # - "traefik.http.middlewares.traefikgeoip.plugin.traefikgeoip.preferXForwardedForHeader=true"
      # - "traefik.http.middlewares.traefikgeoip.plugin.traefikgeoip.failInError=true"
      - "traefik.http.routers.whoami.middlewares=traefikgeoip"
    networks:
      - traefikgeoip_example

  geoipupdate:
    container_name: cii_geoipupdate
    image: ghcr.io/maxmind/geoipupdate
    restart: unless-stopped
    # restart: on-failure
    env_file:
      - ./maxmind.env
    volumes:
      - geoipupdate_data:/usr/share/GeoIP
    networks:
      - traefikgeoip_example

volumes:
  geoipupdate_data:

networks:
  traefikgeoip_example:
    name: traefikgeoip_example
    driver: bridge
```

Request your free maxmind credentials in site and up in
- [MAXMIND](https://www.maxmind.com)
- [MAXMIND signup](https://www.maxmind.com/en/geolite2/signup?utm_source=kb&utm_medium=kb-link&utm_campaign=kb-create-account)

maxmind.env
```env
GEOIPUPDATE_ACCOUNT_ID=6025842
GEOIPUPDATE_LICENSE_KEY=abQ2rY_UMmru2Gd6LrbfGcrmKFwvR1duEDPZ_nmw
GEOIPUPDATE_EDITION_IDS=GeoLite2-ASN GeoLite2-City GeoLite2-Country
GEOIPUPDATE_FREQUENCY=72
```

### Kubernetes

The tricky part of installing this plugin into containerized environments, like Kubernetes,
is that a container should contain a database within it.


> [!WARNING]
> Setup below is provided for demonstration purpose and should not be used on production.
> Traefik's plugin site is observed to be frequently unavailable, 
> so plugin download may fail on pod restart.

Tested with [official Traefik chart](https://artifacthub.io/packages/helm/traefik/traefik) version 26.0.0.

The following snippet should be added to `values.yaml`:

```yaml
experimental:
  plugins:
    geoip2:
      moduleName: github.com/aldy505/traefik-plugin-geoip
      version: v0.22.0
deployment:
  additionalVolumes:
    - name: geoip2
      emptyDir: {}
  initContainers:
    - name: download
      image: alpine
      volumeMounts:
        - name: geoip2
          mountPath: /tmp/geoip2
      command:
        - "/bin/sh"
        - "-ce"
        - |
          wget -P /tmp https://raw.githubusercontent.com/aldy505/traefik-plugin-geoip/main/geolite2.tgz
          tar --directory /tmp/geoip2 -xvzf /tmp/geolite2.tgz
additionalVolumeMounts:
  - name: geoip2
    mountPath: /geoip2
```

### Create Traefik Middleware

```yaml
apiVersion: traefik.io/v1alpha1
kind: Middleware
metadata:
  name: geoip2
  namespace: traefik
spec:
  plugin:
    geoip2:
      cityDbPath: "/geoip2/GeoLite2-City.mmdb"
```

## Configuration

The middleware is configured with the options below. All paths are paths
**inside the Traefik container**, not on the host.

Name | Type | Default | Description
---- | ---- | ------- | ----
`cityDbPath` | string | `""` | Path to a MaxMind **City** database (`GeoLite2-City.mmdb` / `GeoIP2-City.mmdb`). Enables the full city lookup: country, region, city, coordinates, accuracy radius, geohash and postal code.
`countryDbPath` | string | `""` | Path to a MaxMind **Country** database. Enables a country-only lookup (country name and ISO code). Ignored when `cityDbPath` is set.
`asnDbPath` | string | `""` | Path to a MaxMind **ASN** database. Adds the ASN number and organization headers. Can be combined with either `cityDbPath` or `countryDbPath`.
`lightMode` | bool | `false` | Emit a reduced set of headers. Only has an effect when a City database is configured: the country/region **names**, geohash and postal code are omitted and only codes, city, coordinates and accuracy radius are written.
`ipHeader` | string | `""` | Read the client IP from this request header instead of the connection. Takes precedence over `preferXForwardedForHeader` and `RemoteAddr`. Use only when Traefik is behind a trusted proxy that sets the header.
`preferXForwardedForHeader` | bool | `false` | If no `ipHeader` is set, use the **first** address of `X-Forwarded-For` as the client IP. Otherwise the IP is taken from `RemoteAddr`.
`failInError` | bool | `false` | If a configured database cannot be opened, stop the Traefik process (`log.Fatalf`) instead of degrading. Use with care: this takes down the whole proxy, not just this middleware.
`debug` | bool | `false` | Log lookup failures (unknown IP, missing database record) to Traefik's log.
`iso88591` | bool | `false` | Decode names from the database as ISO-8859-1 and write them to headers in that encoding instead of UTF-8. Only needed for legacy downstream services; leave `false` otherwise.

### Database selection

- `cityDbPath` and `countryDbPath` are mutually exclusive in practice: if both
  are set, the City database wins and the Country database is ignored. Use one
  of them.
- `asnDbPath` is independent and is layered on top of whichever geographic
  database is selected.
- At least one database must be provided for any GeoIP header to be emitted.
  With **no** database configured, the middleware is a no-op and sets no
  headers. If a configured database fails to open and `failInError` is
  `false`, the middleware still runs but only sets `GeoIP-IPAddress`.
- If **any** configured database fails to open, no lookup is performed at all
  (city/country and ASN are initialized together), unless `failInError` is
  `true`, in which case Traefik exits.

### Emitted headers

`GeoIP-IPAddress` is always set (for the database-backed middlewares) and
contains the IP that was looked up. The remaining headers depend on the
databases in use:

Header | Mode | Value
------ | ---- | -----
`GeoIP-IPAddress` | all | Client IP used for the lookup.
`X-Country-Name` | city, country | Country name in English.
`X-Country-Code` | city, country | ISO 3166-1 alpha-2 country code.
`X-Region` | city | Region/state name in English (full mode only).
`X-Region-Code` | city | Region/state ISO code.
`X-City` | city | City name in English.
`X-Latitude` | city | Latitude.
`X-Longitude` | city | Longitude.
`GeoIP-Accuracy-Radius` | city | Accuracy radius in **meters**.
`GeoIP-Geohash` | city | 12-character geohash of the coordinates (full mode only).
`GeoIP-Postal-Code` | city | Postal code (full mode only).
`GeoIP-ASN-System-Number` | ASN | Autonomous system number.
`GeoIP-ASN-Organization` | ASN | Autonomous system organization.

Fields that cannot be resolved are set to `XX`.

### Example

```yaml
# Static configuration (traefik.yml or command line)
experimental:
  plugins:
    geoip:
      moduleName: github.com/aldy505/traefik-plugin-geoip
      version: vX.Y.Z
```

```yaml
# Dynamic configuration
http:
  middlewares:
    geoip:
      plugin:
        geoip:
          cityDbPath: /geoip/GeoLite2-City.mmdb
          asnDbPath: /geoip/GeoLite2-ASN.mmdb
          # ipHeader: X-Real-IP
          # preferXForwardedForHeader: true
          # lightMode: true
          # debug: true
```

With this setup the backend receives the `X-*` / `GeoIP-*` headers listed
above for every request routed through the middleware.


## Publishing to the Traefik Plugin Catalog

The catalog polls public GitHub repositories daily and only lists plugins that
meet the [creation requirements](https://plugins.traefik.io/create):

- the repository is **not** a GitHub fork — detach/import the code into a
  standalone repository before submitting;
- the `traefik-plugin` topic is set on the repository;
- a `.traefik.yml` manifest exists at the repository root with a valid
  `import` path and a runnable `testData` block;
- a valid `go.mod` exists at the repository root (this module's path is
  `github.com/aldy505/traefik-plugin-geoip`);
- the release is versioned with a git tag (e.g. `v0.23.0`) — the catalog
  fetches sources through the Go module proxy, so no tag means no release;
- dependencies are vendored and committed (this plugin vendors its MaxMind
  readers under `geoip2/` and `geoip2_iso88591/`, so there is nothing to
  download at runtime).

## Development

Install Go (1.23 or newer), golangci-lint, yaegi and just

```sh
brew install go golangci-lint just
go install github.com/traefik/yaegi/cmd/yaegi@latest
```

To run linter and tests execute this command

```sh
just test
```

# Original Plugin

This project is a fork of https://github.com/traefik-plugins/traefikgeoip2

and some parts of https://github.com/Maronato/traefik_geoip
