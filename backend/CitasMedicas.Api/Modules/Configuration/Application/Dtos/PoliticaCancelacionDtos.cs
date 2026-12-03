namespace CitasMedicas.Api.Modules.Configuration.Application.Dtos;

public record PoliticaCancelacionDto(int HorasAnticipacion, DateTime? FechaActualizacion);

public record ActualizarPoliticaCancelacionRequest(int HorasAnticipacion);
