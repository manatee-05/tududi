{{/* Chart name. */}}
{{- define "tududi.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/* Fully qualified app name. */}}
{{- define "tududi.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{- define "tududi.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "tududi.labels" -}}
helm.sh/chart: {{ include "tududi.chart" . }}
{{ include "tududi.selectorLabels" . }}
app.kubernetes.io/version: {{ (.Values.image.tag | default .Chart.AppVersion) | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{- define "tududi.selectorLabels" -}}
app.kubernetes.io/name: {{ include "tududi.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{- define "tududi.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "tududi.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}

{{- define "tududi.image" -}}
{{- printf "%s:%s" .Values.image.repository (.Values.image.tag | default .Chart.AppVersion) }}
{{- end }}

{{/* Secret holding the admin account and session secret. */}}
{{- define "tududi.authSecretName" -}}
{{- .Values.auth.existingSecret | default (printf "%s-auth" (include "tududi.fullname" .)) }}
{{- end }}

{{- define "tududi.postgresql.fullname" -}}
{{- printf "%s-postgresql" (include "tududi.fullname" .) | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/* Secret holding the external database URL or password, when the chart makes one. */}}
{{- define "tududi.dbSecretName" -}}
{{- if .Values.postgresql.enabled }}
{{- include "tududi.postgresql.fullname" . }}
{{- else if .Values.database.existingSecret }}
{{- .Values.database.existingSecret }}
{{- else }}
{{- printf "%s-db" (include "tududi.fullname" .) }}
{{- end }}
{{- end }}

{{/*
A secret value that stays the same across upgrades: the given value, else the
one already stored in the cluster, else a new random one.
Usage: include "tududi.persistentSecret" (dict "ctx" . "secret" NAME "key" KEY "value" VALUE "length" N)
*/}}
{{- define "tududi.persistentSecret" -}}
{{- if .value }}
{{- .value }}
{{- else }}
{{- $existing := lookup "v1" "Secret" .ctx.Release.Namespace .secret }}
{{- if and $existing (hasKey $existing.data .key) }}
{{- index $existing.data .key | b64dec }}
{{- else }}
{{- randAlphaNum (int .length) }}
{{- end }}
{{- end }}
{{- end }}

{{/* Public URL: config.baseUrl, else the first ingress host. */}}
{{- define "tududi.baseUrl" -}}
{{- if .Values.config.baseUrl }}
{{- .Values.config.baseUrl | trimSuffix "/" }}
{{- else if and .Values.ingress.enabled .Values.ingress.hosts }}
{{- $host := (first .Values.ingress.hosts).host }}
{{- printf "%s://%s" (ternary "https" "http" (gt (len .Values.ingress.tls) 0)) $host }}
{{- end }}
{{- end }}

{{/* Fail early with a clear message when no database is configured. */}}
{{- define "tududi.validateDatabase" -}}
{{- if not .Values.postgresql.enabled }}
{{- $db := .Values.database }}
{{- if not (or $db.url $db.host (and $db.existingSecret $db.existingSecretUrlKey)) }}
{{- fail "\n\ntududi needs PostgreSQL. Set database.url, or database.host (with database.password or database.existingSecret), or database.existingSecret with database.existingSecretUrlKey. To try it out with an in-cluster database, set postgresql.enabled=true." }}
{{- end }}
{{- if and $db.host (not $db.url) (not $db.existingSecretUrlKey) (not $db.password) (not $db.existingSecret) }}
{{- fail "\n\ndatabase.host is set but there is no password: set database.password or database.existingSecret." }}
{{- end }}
{{- end }}
{{- end }}

{{/* Database env for the app container. */}}
{{- define "tududi.databaseEnv" -}}
{{- $secret := include "tududi.dbSecretName" . }}
{{- if .Values.postgresql.enabled }}
- name: DB_HOST
  value: {{ include "tududi.postgresql.fullname" . | quote }}
- name: DB_PORT
  value: "5432"
- name: DB_NAME
  value: {{ .Values.postgresql.database | quote }}
- name: DB_USER
  value: {{ .Values.postgresql.user | quote }}
- name: DB_PASSWORD
  valueFrom:
    secretKeyRef:
      name: {{ $secret }}
      key: password
{{- else }}
{{- $db := .Values.database }}
{{- if or $db.url (and $db.existingSecret $db.existingSecretUrlKey) }}
- name: DATABASE_URL
  valueFrom:
    secretKeyRef:
      name: {{ $secret }}
      key: {{ ternary $db.existingSecretUrlKey "DATABASE_URL" (and (not (empty $db.existingSecret)) (not (empty $db.existingSecretUrlKey))) }}
{{- else }}
- name: DB_HOST
  value: {{ $db.host | quote }}
- name: DB_PORT
  value: {{ $db.port | quote }}
- name: DB_NAME
  value: {{ $db.name | quote }}
- name: DB_USER
  value: {{ $db.user | quote }}
- name: DB_PASSWORD
  valueFrom:
    secretKeyRef:
      name: {{ $secret }}
      key: {{ ternary $db.existingSecretPasswordKey "DB_PASSWORD" (not (empty $db.existingSecret)) }}
{{- end }}
{{- if $db.ssl }}
- name: DB_SSL
  value: {{ $db.ssl | quote }}
{{- end }}
{{- if not $db.sslRejectUnauthorized }}
- name: DB_SSL_REJECT_UNAUTHORIZED
  value: "false"
{{- end }}
{{- end }}
- name: DB_POOL_MAX
  value: {{ .Values.database.poolMax | quote }}
{{- end }}
