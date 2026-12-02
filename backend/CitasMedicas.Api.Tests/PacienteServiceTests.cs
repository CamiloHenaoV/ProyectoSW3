using CitasMedicas.Api.Modules.Patients.Application.Services;
using CitasMedicas.Api.Modules.Patients.Application.Dtos;
using CitasMedicas.Api.Modules.Patients.Application.Interfaces;
using CitasMedicas.Api.Modules.Patients.Domain;
using CitasMedicas.Api.Modules.Patients.Infrastructure;
using CitasMedicas.Api.Shared.Infrastructure;
using MongoDB.Driver;
using Xunit;

namespace CitasMedicas.Api.Tests;

public class PacienteServiceTests
{
    [Fact]
    public async Task BuscarPorDocumentoAsync_DevuelveSoloElResumenYLimitaResultados()
    {
        var repository = new FakePacienteRepository
        {
            Resultados =
            [
                new Paciente
                {
                    Id = "paciente-1",
                    Nombre = "Ana López",
                    DocumentoIdentidad = "1234567890",
                    Email = "ana@example.com",
                    PasswordHash = "no-debe-exponerse"
                }
            ]
        };
        var service = CrearServicio(repository);

        var resultados = await service.BuscarPorDocumentoAsync(" 123 ", 100);

        var paciente = Assert.Single(resultados);
        Assert.Equal("paciente-1", paciente.Id);
        Assert.Equal("Ana López", paciente.Nombre);
        Assert.Equal("1234567890", paciente.DocumentoIdentidad);
        Assert.Equal("123", repository.PrefijoBuscado);
        Assert.Equal(20, repository.LimiteSolicitado);
    }

    [Theory]
    [InlineData("")]
    [InlineData("12")]
    [InlineData("12*")]
    public async Task BuscarPorDocumentoAsync_RechazaPrefijosInvalidos(string prefijo)
    {
        var service = CrearServicio(new FakePacienteRepository());

        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.BuscarPorDocumentoAsync(prefijo, 8));
    }

    [Fact]
    public async Task ResolverIdentidadKeycloakAsync_EncuentraPacientePorSubject()
    {
        var paciente = new Paciente
        {
            Id = "paciente-1",
            Nombre = "Ana López",
            DocumentoIdentidad = "1234567890",
            KeycloakSubjectId = "keycloak-subject",
            Rol = "Paciente"
        };
        var repository = new FakePacienteRepository { PacientePorDocumento = paciente };
        var service = CrearServicio(repository);

        var resultado = await service.ResolverIdentidadKeycloakAsync("keycloak-subject");

        Assert.NotNull(resultado);
        Assert.Equal(paciente.Id, resultado.Id);
        Assert.Equal("keycloak-subject", paciente.KeycloakSubjectId);
    }

    [Fact]
    public async Task ResolverIdentidadKeycloakAsync_RechazaCuentasSinPacienteVinculado()
    {
        var service = CrearServicio(new FakePacienteRepository());

        var resultado = await service.ResolverIdentidadKeycloakAsync("keycloak-subject");

        Assert.Null(resultado);
    }

    [Fact]
    public async Task CompletarPerfilKeycloakAsync_CreaPacienteSinGuardarContrasena()
    {
        var repository = new FakePacienteRepository();
        var service = CrearServicio(repository);

        var paciente = await service.CompletarPerfilKeycloakAsync(
            new CompletarPerfilPacienteRequest("1234567890", "+573001234567"),
            "José Pérez",
            "jose@example.com",
            "keycloak-subject",
            emailVerified: true);

        var guardado = Assert.Single(repository.Registros);
        Assert.Equal("jose@example.com", paciente.Email);
        Assert.Equal("José Pérez", guardado.Nombre);
        Assert.Equal("keycloak-subject", guardado.KeycloakSubjectId);
        Assert.Equal(string.Empty, guardado.PasswordHash);
        Assert.Equal("Paciente", guardado.Rol);
    }

    [Fact]
    public async Task CompletarPerfilKeycloakAsync_RechazaNombreAusenteDeKeycloak()
    {
        var repository = new FakePacienteRepository();
        var service = CrearServicio(repository);

        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.CompletarPerfilKeycloakAsync(
                new CompletarPerfilPacienteRequest("1234567890", "3001234567"),
                "",
                "jose@example.com",
                "keycloak-subject",
                emailVerified: true));

        Assert.Empty(repository.Registros);
    }

    [Fact]
    public async Task CompletarPerfilKeycloakAsync_CreaPacienteNuevoConCorreoNoVerificado()
    {
        var repository = new FakePacienteRepository();
        var service = CrearServicio(repository);

        var paciente = await service.CompletarPerfilKeycloakAsync(
            new CompletarPerfilPacienteRequest("1234567890", "+573001234567"),
            "José Pérez",
            "jose@example.com",
            "keycloak-subject",
            emailVerified: false);

        Assert.Equal("jose@example.com", paciente.Email);
        Assert.Equal("keycloak-subject", Assert.Single(repository.Registros).KeycloakSubjectId);
    }

    [Fact]
    public async Task CompletarPerfilKeycloakAsync_VinculaRegistroPendienteDelMismoCorreoYCedula()
    {
        var pendiente = new Paciente
        {
            Id = "paciente-pendiente",
            Nombre = "José Pérez",
            DocumentoIdentidad = "1234567890",
            Telefono = "3001234567",
            Email = "jose@example.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("ClaveTest987")
        };
        var repository = new FakePacienteRepository { Registros = [pendiente] };
        var service = CrearServicio(repository);

        var paciente = await service.CompletarPerfilKeycloakAsync(
            new CompletarPerfilPacienteRequest("1234567890", "+573001234567"),
            "José Pérez",
            "jose@example.com",
            "keycloak-subject",
            emailVerified: true);

        Assert.Equal("paciente-pendiente", paciente.Id);
        Assert.Equal("keycloak-subject", pendiente.KeycloakSubjectId);
        Assert.Equal(string.Empty, pendiente.PasswordHash);
    }

    [Fact]
    public async Task CompletarPerfilKeycloakAsync_NoVinculaRegistroExistenteConCorreoNoVerificado()
    {
        var pendiente = new Paciente
        {
            Id = "paciente-pendiente",
            DocumentoIdentidad = "1234567890",
            Email = "jose@example.com",
            PasswordHash = "hash-existente"
        };
        var service = CrearServicio(new FakePacienteRepository { Registros = [pendiente] });

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CompletarPerfilKeycloakAsync(
                new CompletarPerfilPacienteRequest("1234567890", "3001234567"),
                "José Pérez",
                "jose@example.com",
                "keycloak-subject",
                emailVerified: false));

        Assert.Contains("verifica el correo", error.Message.ToLowerInvariant());
        Assert.Null(pendiente.KeycloakSubjectId);
        Assert.Equal("hash-existente", pendiente.PasswordHash);
    }

    [Fact]
    public async Task CompletarPerfilKeycloakAsync_RechazaVincularCorreoExistenteConOtraCedula()
    {
        var pendiente = new Paciente
        {
            Id = "paciente-pendiente",
            DocumentoIdentidad = "1111111111",
            Email = "jose@example.com"
        };
        var service = CrearServicio(new FakePacienteRepository { Registros = [pendiente] });

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CompletarPerfilKeycloakAsync(
                new CompletarPerfilPacienteRequest("1234567890", "3001234567"),
                "José Pérez",
                "jose@example.com",
                "keycloak-subject",
                emailVerified: true));
    }

    private static PacienteService CrearServicio(FakePacienteRepository repository) => new(repository);

    private sealed class FakePacienteRepository : IPacienteRepository
    {
        public List<Paciente> Registros { get; set; } = [];
        public List<Paciente> Resultados { get; init; } = [];
        public Paciente? PacientePorDocumento { get; init; }
        public string? PrefijoBuscado { get; private set; }
        public int LimiteSolicitado { get; private set; }

        public Task<List<Paciente>> BuscarPorDocumentoAsync(string prefijo, int limite)
        {
            PrefijoBuscado = prefijo;
            LimiteSolicitado = limite;
            return Task.FromResult(Resultados);
        }

        public Task<List<Paciente>> GetAllAsync(FilterDefinition<Paciente>? filter = null) => Task.FromResult(Resultados.Concat(Registros).ToList());
        public Task<Paciente?> GetByIdAsync(string id) => Task.FromResult(Registros.Concat(Resultados).FirstOrDefault(p => p.Id == id));
        public Task<Paciente?> FindOneAsync(FilterDefinition<Paciente> filter) => Task.FromResult(Registros.FirstOrDefault());
        public Task<Paciente?> BuscarPorEmailAsync(string email)
            => Task.FromResult(Registros.FirstOrDefault(p => p.Email == email));
        public Task<Paciente?> BuscarPorDocumentoExactoAsync(string documento)
            => Task.FromResult((PacientePorDocumento?.DocumentoIdentidad == documento ? PacientePorDocumento : null) ??
                Registros.Concat(Resultados).FirstOrDefault(p => p.DocumentoIdentidad == documento));
        public Task<Paciente?> BuscarPorSubjectKeycloakAsync(string subjectId)
            => Task.FromResult(Registros.Concat(Resultados).Concat(PacientePorDocumento is null ? [] : [PacientePorDocumento])
                .FirstOrDefault(p => p.KeycloakSubjectId == subjectId));
        public Task<bool> VincularIdentidadKeycloakAsync(string pacienteId, string subjectId)
        {
            var paciente = Registros.Concat(PacientePorDocumento is null ? [] : [PacientePorDocumento])
                .FirstOrDefault(p => p.Id == pacienteId);
            if (paciente is null ||
                (paciente.KeycloakSubjectId is not null && paciente.KeycloakSubjectId != subjectId))
                return Task.FromResult(false);

            paciente.KeycloakSubjectId = subjectId;
            return Task.FromResult(true);
        }
        public Task<bool> VincularPerfilKeycloakAsync(
            string pacienteId,
            string subjectId,
            string email,
            string nombre,
            string documento,
            string telefono)
        {
            var paciente = Registros.Concat(PacientePorDocumento is null ? [] : [PacientePorDocumento])
                .FirstOrDefault(p => p.Id == pacienteId);
            if (paciente is null ||
                paciente.Email != email ||
                (!string.IsNullOrWhiteSpace(paciente.KeycloakSubjectId) &&
                 paciente.KeycloakSubjectId != subjectId))
            {
                return Task.FromResult(false);
            }

            paciente.KeycloakSubjectId = subjectId;
            paciente.PasswordHash = string.Empty;
            paciente.Nombre = nombre;
            paciente.DocumentoIdentidad = documento;
            paciente.Telefono = telefono;
            return Task.FromResult(true);
        }
        public Task CreateAsync(Paciente entity)
        {
            Registros.Add(entity);
            return Task.CompletedTask;
        }
        public Task<bool> UpdateAsync(string id, Paciente entity) => Task.FromResult(false);
        public Task<bool> DeleteAsync(string id) => Task.FromResult(false);
    }

}
