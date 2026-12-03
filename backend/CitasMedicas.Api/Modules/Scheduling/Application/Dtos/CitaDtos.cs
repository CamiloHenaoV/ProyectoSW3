namespace CitasMedicas.Api.Modules.Scheduling.Application.Dtos;

public record AgendarCitaRequest(string MedicoId, DateTime Fecha, TimeSpan HoraInicio);

public record ReagendarCitaRequest(DateTime Fecha, TimeSpan HoraInicio);

/// <summary>CR-01: Categoria es Viaje, Salud, Trabajo u Otro; Motivo es obligatorio solo con «Otro».</summary>
public record CancelarCitaRequest(string? Motivo = null, string? Categoria = null);

public record CitaListadoDto(
    string Id,
    string MedicoId,
    string NombreMedico,
    DateTime Fecha,
    TimeSpan HoraInicio,
    TimeSpan HoraFin,
    string Estado,
    string? PacienteId,
    string? PacienteNombre = null,
    string? PacienteDocumento = null,
    string? MotivoCancelacion = null);

public record FranjaDisponibleDto(DateTime Fecha, TimeSpan HoraInicio, TimeSpan HoraFin);
