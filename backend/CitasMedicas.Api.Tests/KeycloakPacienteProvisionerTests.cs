using System.Net;
using System.Text;
using CitasMedicas.Api.Modules.Patients.Infrastructure;
using Microsoft.Extensions.Configuration;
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

    private sealed class TestHttpClientFactory(HttpMessageHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(handler, disposeHandler: false);
    }

    private sealed class KeycloakHttpMessageHandler : HttpMessageHandler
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
                    JsonResponse(HttpStatusCode.OK, """{"access_token":"test-token"}"""),
                "/auth/admin/realms/piedrazul-keycloak/users" =>
                    new HttpResponseMessage(HttpStatusCode.Created)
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
}
