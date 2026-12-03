using CitasMedicas.Api.Modules.Configuration.Application.Dtos;
using CitasMedicas.Api.Modules.Configuration.Application.Interfaces;
using CitasMedicas.Api.Modules.Configuration.Domain;
using CitasMedicas.Api.Modules.Configuration.Infrastructure;

namespace CitasMedicas.Api.Modules.Configuration.Application.Services;

/// <summary>
/// Lee el plazo de la base de datos en cada consulta: si el administrador lo cambia,
/// la nueva regla aplica de inmediato, sin reiniciar ni volver a desplegar.
/// </summary>
public class PoliticaCancelacionService : IPoliticaCancelacionService
{
    private readonly IParametrosCancelacionRepository _repository;
    private readonly TimeProvider _reloj;

    public PoliticaCancelacionService(IParametrosCancelacionRepository repository, TimeProvider? reloj = null)
    {
        _repository = repository;
        _reloj = reloj ?? TimeProvider.System;
    }

    public async Task<PoliticaCancelacionDto> ObtenerAsync()
    {
        var parametros = await _repository.ObtenerAsync();
        return parametros is null
            ? new PoliticaCancelacionDto(ParametrosCancelacion.HorasPorDefecto, null)
            : new PoliticaCancelacionDto(parametros.HorasAnticipacion, parametros.FechaActualizacion);
    }

    public async Task<int> ObtenerHorasAnticipacionAsync()
        => (await ObtenerAsync()).HorasAnticipacion;

    public async Task<PoliticaCancelacionDto> ActualizarAsync(
        ActualizarPoliticaCancelacionRequest request,
        string? actualizadoPor = null)
    {
        if (request is null)
            throw new ArgumentNullException(nameof(request));

        if (request.HorasAnticipacion is < ParametrosCancelacion.HorasMinimas or > ParametrosCancelacion.HorasMaximas)
            throw new ArgumentException(
                $"El plazo de cancelación debe estar entre {ParametrosCancelacion.HorasMinimas} y {ParametrosCancelacion.HorasMaximas} horas.");

        var parametros = new ParametrosCancelacion
        {
            HorasAnticipacion = request.HorasAnticipacion,
            FechaActualizacion = _reloj.GetUtcNow().UtcDateTime,
            ActualizadoPor = string.IsNullOrWhiteSpace(actualizadoPor) ? null : actualizadoPor
        };

        await _repository.GuardarAsync(parametros);
        return new PoliticaCancelacionDto(parametros.HorasAnticipacion, parametros.FechaActualizacion);
    }
}
