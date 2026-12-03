using CitasMedicas.Api.Modules.Configuration.Application.Dtos;

namespace CitasMedicas.Api.Modules.Configuration.Application.Interfaces;

/// <summary>CR-01: plazo mínimo de cancelación configurable por el administrador.</summary>
public interface IPoliticaCancelacionService
{
    Task<PoliticaCancelacionDto> ObtenerAsync();
    Task<int> ObtenerHorasAnticipacionAsync();
    Task<PoliticaCancelacionDto> ActualizarAsync(ActualizarPoliticaCancelacionRequest request, string? actualizadoPor = null);
}
