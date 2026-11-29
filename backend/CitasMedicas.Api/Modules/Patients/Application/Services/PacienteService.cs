using CitasMedicas.Api.Modules.Patients.Application.Dtos;
using CitasMedicas.Api.Modules.Patients.Application.Interfaces;
using CitasMedicas.Api.Modules.Patients.Domain;
using CitasMedicas.Api.Modules.Patients.Infrastructure;
using CitasMedicas.Api.Shared.Security;

namespace CitasMedicas.Api.Modules.Patients.Application.Services;

public class PacienteService : IPacienteService
{
    private readonly IPacienteRepository _repository;

    public PacienteService(IPacienteRepository repository)
    {
        _repository = repository;
    }

    public async Task<PacienteDto> CompletarPerfilKeycloakAsync(
        CompletarPerfilPacienteRequest request,
        string email,
        string subjectId,
        bool emailVerified)
    {
        if (request is null)
            throw new ArgumentNullException(nameof(request));

        if (string.IsNullOrWhiteSpace(subjectId))
            throw new ArgumentException("La identidad de Keycloak es obligatoria.");

        if (string.IsNullOrWhiteSpace(email) ||
            !System.Net.Mail.MailAddress.TryCreate(email.Trim(), out _))
            throw new ArgumentException("El correo de Keycloak no es válido.");

        if (string.IsNullOrWhiteSpace(request.Nombre) || request.Nombre.Trim().Length < 3)
            throw new ArgumentException("Escribe tu nombre completo.");

        if (string.IsNullOrWhiteSpace(request.DocumentoIdentidad))
            throw new ArgumentException("La cédula es obligatoria.");

        var documento = request.DocumentoIdentidad.Trim();
        if (documento.Length is < 5 or > 12 || !documento.All(char.IsDigit))
            throw new ArgumentException("La cédula debe tener entre 5 y 12 dígitos.");

        if (string.IsNullOrWhiteSpace(request.Telefono))
            throw new ArgumentException("El teléfono es obligatorio.");

        var telefono = request.Telefono.Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(
                telefono,
                @"^\+?\d{7,15}$"))
            throw new ArgumentException("Escribe un teléfono de 7 a 15 dígitos.");

        email = email.Trim().ToLowerInvariant();
        var nombre = request.Nombre.Trim();
        var pacientePorSubject = await _repository.BuscarPorSubjectKeycloakAsync(subjectId);
        if (pacientePorSubject is not null)
        {
            if (pacientePorSubject.Rol != Roles.Paciente ||
                !string.Equals(pacientePorSubject.Email, email, StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("La identidad de Keycloak ya está vinculada a otro correo.");

            var pacientePorDocumento = await _repository.BuscarPorDocumentoExactoAsync(documento);
            if (pacientePorDocumento is not null && pacientePorDocumento.Id != pacientePorSubject.Id)
                throw new InvalidOperationException("Ya existe una cuenta con esa cédula.");

            if (!await _repository.VincularPerfilKeycloakAsync(
                    pacientePorSubject.Id,
                    subjectId,
                    email,
                    nombre,
                    documento,
                    telefono))
            {
                throw new InvalidOperationException("No fue posible actualizar el perfil del paciente.");
            }

            return CrearDto(pacientePorSubject, subjectId, nombre, documento, telefono);
        }

        var pacientePorEmail = await _repository.BuscarPorEmailAsync(email);
        if (pacientePorEmail is not null)
        {
            if (!emailVerified)
                throw new InvalidOperationException(
                    "Para vincular un perfil existente, verifica el correo electrónico de Keycloak.");

            if (pacientePorEmail.Rol != Roles.Paciente ||
                !string.IsNullOrWhiteSpace(pacientePorEmail.KeycloakSubjectId) ||
                (!string.IsNullOrWhiteSpace(pacientePorEmail.DocumentoIdentidad) &&
                 pacientePorEmail.DocumentoIdentidad != documento))
            {
                throw new InvalidOperationException("El correo o la cédula ya están asociados a otra cuenta.");
            }

            if (!await _repository.VincularPerfilKeycloakAsync(
                    pacientePorEmail.Id,
                    subjectId,
                    email,
                    nombre,
                    documento,
                    telefono))
            {
                throw new InvalidOperationException("No fue posible vincular el perfil con la cuenta de Keycloak.");
            }

            return CrearDto(pacientePorEmail, subjectId, nombre, documento, telefono);
        }

        var pacienteConDocumento = await _repository.BuscarPorDocumentoExactoAsync(documento);
        if (pacienteConDocumento is not null)
            throw new InvalidOperationException("Ya existe una cuenta con esa cédula.");

        var paciente = new Paciente
        {
            Nombre = nombre,
            DocumentoIdentidad = documento,
            Telefono = telefono,
            Email = email,
            KeycloakSubjectId = subjectId,
            PasswordHash = string.Empty,
            Rol = Roles.Paciente
        };
        await _repository.CreateAsync(paciente);

        return CrearDto(paciente, subjectId, nombre, documento, telefono);
    }

    public async Task<PacienteDto?> ObtenerPorIdAsync(string id)
    {
        var paciente = await _repository.GetByIdAsync(id);
        return paciente is null ? null : new PacienteDto(
            paciente.Id,
            paciente.Nombre,
            paciente.DocumentoIdentidad,
            paciente.Telefono,
            paciente.Email);
    }

    public async Task<PacienteDto?> ResolverIdentidadKeycloakAsync(string documento, string subjectId)
    {
        if (string.IsNullOrWhiteSpace(documento) || string.IsNullOrWhiteSpace(subjectId))
            return null;

        var paciente = await _repository.BuscarPorDocumentoExactoAsync(documento.Trim());
        if (paciente is null ||
            (!string.IsNullOrWhiteSpace(paciente.KeycloakSubjectId) &&
             !string.Equals(paciente.KeycloakSubjectId, subjectId, StringComparison.Ordinal)))
        {
            return null;
        }

        if (!await _repository.VincularIdentidadKeycloakAsync(paciente.Id, subjectId))
            return null;

        return new PacienteDto(
            paciente.Id,
            paciente.Nombre,
            paciente.DocumentoIdentidad,
            paciente.Telefono,
            paciente.Email);
    }

    public async Task<List<PacienteResumenDto>> BuscarPorDocumentoAsync(string prefijo, int limite)
    {
        var documento = prefijo?.Trim();
        if (string.IsNullOrEmpty(documento) ||
            documento.Length is < 3 or > 32 ||
            !documento.All(c => char.IsLetterOrDigit(c) || c == '-'))
        {
            throw new ArgumentException("La cédula debe tener entre 3 y 32 caracteres alfanuméricos.");
        }

        if (limite < 1)
            throw new ArgumentOutOfRangeException(nameof(limite), "El límite debe ser mayor que cero.");

        var pacientes = await _repository.BuscarPorDocumentoAsync(documento, Math.Min(limite, 20));
        return pacientes
            .Select(p => new PacienteResumenDto(p.Id, p.Nombre, p.DocumentoIdentidad))
            .ToList();
    }

    private static PacienteDto CrearDto(
        Paciente paciente,
        string subjectId,
        string nombre,
        string documento,
        string telefono)
    {
        paciente.Nombre = nombre;
        paciente.DocumentoIdentidad = documento;
        paciente.Telefono = telefono;
        paciente.PasswordHash = string.Empty;
        paciente.KeycloakSubjectId = subjectId;
        return new PacienteDto(
            paciente.Id,
            nombre,
            documento,
            telefono,
            paciente.Email);
    }
}
