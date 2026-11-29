using System.Net;
using System.Text;
using System.Text.Json;
using CitasMedicas.Api.Modules.Patients.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace CitasMedicas.Api.Tests;

public sealed class KeycloakPacienteProvisionerTests
{
    [Fact]
    public async Task CrearUsuarioAsync_PreservaPrefijoAuthDelIssuerEnRutasAdministrativas()
    {
        var handler = new KeycloakHttpMessageHandler();
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Keycloak:Authority"] =
                    "https://lemur-17.cloud-iam.com/auth/realms/piedrazul-keycloak",
                ["Keycloak:Realm"] = "piedrazul-keycloak",
                ["Keycloak:ServiceClientId"] = "piedrazul-api",
                ["Keycloak:ServiceClientSecret"] = "test-secret"
            })
            .Build();
        var provisioner = new KeycloakPacienteProvisioner(
            new TestHttpClientFactory(handler),
            configuration,
            NullLogger<KeycloakPacienteProvisioner>.Instance);

        await provisioner.CrearUsuarioAsync(
            "paciente@example.com",
            "Paciente Prueba",
            "123456789",
            "TestPassword123");

        Assert.Equal(
            [
                "/auth/realms/piedrazul-keycloak/protocol/openid-connect/token",
                "/auth/admin/realms/piedrazul-keycloak/users",
                "/auth/admin/realms/piedrazul-keycloak/roles/Paciente",
                "/auth/admin/realms/piedrazul-keycloak/users/user-123/role-mappings/realm"
            ],
            handler.RequestPaths);
    }

    [Fact]
    public async Task CrearUsuarioAsync_RegistraDiagnosticoSeguroCuandoAdminApiRechazaToken()
    {
        var token = CrearJwtDiagnostico();
        var handler = new KeycloakHttpMessageHandler(
            accessToken: token,
            createUserResponseFactory: () => new HttpResponseMessage(HttpStatusCode.Unauthorized)
            {
                Headers =
                {
                    WwwAuthenticate = { new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", "error=\"invalid_token\"") }
                },
                Content = new StringContent("{\"error\":\"invalid token\"}")
            });
        var logger = new CapturingLogger<KeycloakPacienteProvisioner>();
        var configuration = CrearConfiguracion();
        var provisioner = new KeycloakPacienteProvisioner(
            new TestHttpClientFactory(handler),
            configuration,
            logger);

        await Assert.ThrowsAsync<KeycloakProvisioningException>(() =>
            provisioner.CrearUsuarioAsync(
                "paciente@example.com",
                "Paciente Prueba",
                "123456789",
                "TestPassword123"));

        var diagnostic = Assert.Single(logger.Messages);
        Assert.Contains("HTTP 401", diagnostic);
        Assert.Contains("invalid_token", diagnostic);
        Assert.Contains("\"azp\":\"piedrazul-api\"", diagnostic);
        Assert.Contains("\"header_typ\":\"JWT\"", diagnostic);
        Assert.Contains("\"payload_typ\":\"Bearer\"", diagnostic);
        Assert.Contains("\"manage-users\"", diagnostic);
        Assert.DoesNotContain("sensitive-subject", diagnostic);
        Assert.DoesNotContain(token, diagnostic);
    }

    private static IConfiguration CrearConfiguracion() =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Keycloak:Authority"] =
                    "https://lemur-17.cloud-iam.com/auth/realms/piedrazul-keycloak",
                ["Keycloak:Realm"] = "piedrazul-keycloak",
                ["Keycloak:ServiceClientId"] = "piedrazul-api",
                ["Keycloak:ServiceClientSecret"] = "test-secret"
            })
            .Build();

    private static string CrearJwtDiagnostico()
    {
        static string Encode(string json) =>
            Convert.ToBase64String(Encoding.UTF8.GetBytes(json))
                .TrimEnd('=')
                .Replace('+', '-')
                .Replace('/', '_');

        var header = Encode("""{"alg":"RS256","typ":"JWT"}""");
        var payload = Encode(
            """{"iss":"https://lemur-17.cloud-iam.com/auth/realms/piedrazul-keycloak","aud":["realm-management"],"azp":"piedrazul-api","typ":"Bearer","sub":"sensitive-subject","resource_access":{"realm-management":{"roles":["manage-users","view-users","query-users"]}}}""");
        return $"{header}.{payload}.signature";
    }

    private sealed class TestHttpClientFactory(HttpMessageHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(handler, disposeHandler: false);
    }

    private sealed class KeycloakHttpMessageHandler(
        string accessToken = "test-token",
        Func<HttpResponseMessage>? createUserResponseFactory = null) : HttpMessageHandler
    {
        public List<string> RequestPaths { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            var path = request.RequestUri!.AbsolutePath;
            RequestPaths.Add(path);

            var response = path switch
            {
                "/auth/realms/piedrazul-keycloak/protocol/openid-connect/token" =>
                    JsonResponse(HttpStatusCode.OK, JsonSerializer.Serialize(new { access_token = accessToken })),
                "/auth/admin/realms/piedrazul-keycloak/users" =>
                    createUserResponseFactory?.Invoke() ?? new HttpResponseMessage(HttpStatusCode.Created)
                    {
                        Headers =
                        {
                            Location = new Uri(
                                "https://lemur-17.cloud-iam.com/auth/admin/realms/piedrazul-keycloak/users/user-123")
                        }
                    },
                "/auth/admin/realms/piedrazul-keycloak/roles/Paciente" =>
                    JsonResponse(HttpStatusCode.OK, """{"id":"role-123","name":"Paciente"}"""),
                "/auth/admin/realms/piedrazul-keycloak/users/user-123/role-mappings/realm" =>
                    new HttpResponseMessage(HttpStatusCode.NoContent),
                _ => new HttpResponseMessage(HttpStatusCode.NotFound)
            };

            return Task.FromResult(response);
        }

        private static HttpResponseMessage JsonResponse(HttpStatusCode statusCode, string json) =>
            new(statusCode)
            {
                Content = new StringContent(json, Encoding.UTF8, "application/json")
            };
    }

    private sealed class CapturingLogger<T> : ILogger<T>
    {
        public List<string> Messages { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            Messages.Add(formatter(state, exception));
        }
    }
}
