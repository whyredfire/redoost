{{/*
Kubernetes caps label values and most names at 63 characters
*/}}
{{- define "redoost.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Uses the release name alone when it already contains the chart name
*/}}
{{- define "redoost.fullname" -}}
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

{{/*
On every resource; pods add app.kubernetes.io/component to tell the parts apart
*/}}
{{- define "redoost.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{ include "redoost.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Kept apart from the other labels, as a Deployment's selector can't change once it's created
*/}}
{{- define "redoost.selectorLabels" -}}
app.kubernetes.io/name: {{ include "redoost.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Image reference from {repository, tag}, defaulting the tag to the app version
*/}}
{{- define "redoost.image" -}}
{{- printf "%s:%s" .image.repository (.image.tag | default .context.Chart.AppVersion) }}
{{- end }}

{{/*
The user's own Secret when they name one, or else the one this chart makes
*/}}
{{- define "redoost.s3SecretName" -}}
{{- .Values.s3.existingSecret | default (printf "%s-s3" (include "redoost.fullname" .)) }}
{{- end }}

{{/*
With redoost.securityContext, meets the restricted Pod Security Standard
*/}}
{{- define "redoost.podSecurityContext" -}}
runAsNonRoot: true
seccompProfile:
  type: RuntimeDefault
{{- end }}

{{/*
The root filesystem is read-only, so anything a container writes to needs a volume
*/}}
{{- define "redoost.securityContext" -}}
allowPrivilegeEscalation: false
readOnlyRootFilesystem: true
capabilities:
  drop:
    - ALL
{{- end }}

{{/*
Settings shared by the API, its migrations, the bucket setup Job, and cleanup
*/}}
{{- define "redoost.apiEnvFrom" -}}
- configMapRef:
    name: {{ include "redoost.fullname" . }}-api
- secretRef:
    name: {{ include "redoost.s3SecretName" . }}
- secretRef:
    name: {{ include "redoost.authSecretName" . }}
- secretRef:
    name: {{ include "redoost.databaseSecretName" . }}
{{- end }}

{{/*
Chosen like redoost.s3SecretName
*/}}
{{- define "redoost.authSecretName" -}}
{{- .Values.auth.existingSecret | default (printf "%s-auth" (include "redoost.fullname" .)) }}
{{- end }}

{{/*
Ports for the network policies, read from the URLs so they're only set once
*/}}
{{- define "redoost.oidcPort" -}}
{{- $issuer := urlParse .Values.auth.oidc.issuer }}
{{- include "redoost.port" (dict "host" $issuer.host "default" (ternary "443" "80" (eq $issuer.scheme "https"))) }}
{{- end }}

{{/*
Chosen like redoost.s3SecretName, failing early as the API can't start without a database
*/}}
{{- define "redoost.databaseSecretName" -}}
{{- if not (or .Values.database.url .Values.database.existingSecret) }}
{{- fail "Set database.url or database.existingSecret" }}
{{- end }}
{{- .Values.database.existingSecret | default (printf "%s-database" (include "redoost.fullname" .)) }}
{{- end }}

{{/*
Port of a host:port string, or the given default when there is none
*/}}
{{- define "redoost.port" -}}
{{- $port := regexFind "[0-9]+$" (regexFind ":[0-9]+$" .host) }}
{{- $port | default .default }}
{{- end }}

{{/*
Egress rule for cluster DNS
*/}}
{{- define "redoost.dnsEgress" -}}
- to:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: kube-system
      podSelector:
        matchLabels:
          k8s-app: kube-dns
  ports:
    - protocol: UDP
      port: 53
    - protocol: TCP
      port: 53
{{- end }}

{{- define "redoost.s3Port" -}}
{{- $s3 := urlParse .Values.s3.endpoint }}
{{- include "redoost.port" (dict "host" $s3.host "default" (ternary "443" "80" (eq $s3.scheme "https"))) }}
{{- end }}

{{- define "redoost.tracingPort" -}}
{{- $endpoint := urlParse .Values.tracing.endpoint }}
{{- include "redoost.port" (dict "host" $endpoint.host "default" (ternary "443" "80" (eq $endpoint.scheme "https"))) }}
{{- end }}

{{/*
With database.existingSecret the URL isn't known here, so it falls back to 5432
*/}}
{{- define "redoost.databasePort" -}}
{{- include "redoost.port" (dict "host" (urlParse .Values.database.url).host "default" "5432") }}
{{- end }}

{{/*
websiteUpstream has no scheme, so there's nothing to parse as a URL
*/}}
{{- define "redoost.websitePort" -}}
{{- include "redoost.port" (dict "host" .Values.s3.websiteUpstream "default" "80") }}
{{- end }}
