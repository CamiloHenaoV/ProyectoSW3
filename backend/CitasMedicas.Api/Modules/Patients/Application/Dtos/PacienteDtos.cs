namespace CitasMedicas.Api.Modules.Patients.Application.Dtos;

public record CompletarPerfilPacienteRequest(
    string Nombre,
    string DocumentoIdentidad,
    string Telefono
);

public record PacienteDto(string Id, string Nombre, string DocumentoIdentidad, string Telefono, string Email);

public record PacienteResumenDto(string Id, string Nombre, string DocumentoIdentidad);