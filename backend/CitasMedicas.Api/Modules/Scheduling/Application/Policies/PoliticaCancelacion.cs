using CitasMedicas.Api.Modules.Scheduling.Domain;

namespace CitasMedicas.Api.Modules.Scheduling.Application.Policies;

/// <summary>
/// Patrón Policy: reglas de la cancelación de citas (RF6, ajustadas por CR-01).
/// El plazo ya no es una constante: llega como parámetro desde la configuración
/// que define el administrador. La política solo sabe cómo aplicarlo.
/// </summary>
public static class PoliticaCancelacion
{
    public static readonly TimeSpan DesfaseColombia = TimeSpan.FromHours(-5);

    public const int LongitudMaximaMotivo = 500;

    public static readonly IReadOnlyList<CategoriaCancelacion> Categorias =
        Enum.GetValues<CategoriaCancelacion>();

    public const string MensajeMotivoRequerido =
        "Debes elegir la justificación de la cancelación (Viaje, Salud, Trabajo u Otro).";

    public const string MensajeMotivoOtroRequerido =
        "Si la justificación es «Otro», debes escribir el motivo.";

    public const string MensajeCategoriaInvalida =
        "La justificación debe ser Viaje, Salud, Trabajo u Otro.";

    public static string MensajeMotivoMuyLargo =>
        $"La justificación no puede superar {LongitudMaximaMotivo} caracteres.";

    /// <summary>Mensaje con el plazo vigente, por ejemplo «48 horas (2 días)».</summary>
    public static string MensajeAnticipacion(int horasAnticipacion)
        => $"Solo puedes cancelar una cita con al menos {DescribirPlazo(horasAnticipacion)} de anticipación.";

    public static string DescribirPlazo(int horas)
    {
        var texto = horas == 1 ? "1 hora" : $"{horas} horas";
        if (horas >= 24 && horas % 24 == 0)
        {
            var dias = horas / 24;
            texto += dias == 1 ? " (1 día)" : $" ({dias} días)";
        }
        return texto;
    }

    public static DateTime InicioLocal(DateTime fecha, TimeSpan horaInicio)
        => DateTime.SpecifyKind(fecha.Date, DateTimeKind.Unspecified) + horaInicio;

    public static DateTime AhoraLocal(DateTimeOffset ahora)
        => ahora.ToOffset(DesfaseColombia).DateTime;

    public static bool CumpleAnticipacion(
        DateTime fecha,
        TimeSpan horaInicio,
        DateTimeOffset ahora,
        int horasAnticipacion)
        => InicioLocal(fecha, horaInicio) - AhoraLocal(ahora) >= TimeSpan.FromHours(horasAnticipacion);

    /// <summary>
    /// Convierte la justificación recibida en (categoría, texto a guardar).
    /// Viaje, Salud y Trabajo se guardan con su nombre; «Otro» exige el motivo escrito.
    /// Un texto sin categoría (clientes anteriores) se interpreta como «Otro».
    /// </summary>
    public static (CategoriaCancelacion? Categoria, string? Motivo) ResolverJustificacion(
        string? categoria,
        string? motivo,
        bool obligatoria)
    {
        var motivoLimpio = string.IsNullOrWhiteSpace(motivo) ? null : motivo.Trim();
        if (motivoLimpio is { Length: > LongitudMaximaMotivo })
            throw new InvalidOperationException(MensajeMotivoMuyLargo);

        CategoriaCancelacion? categoriaElegida = null;
        if (!string.IsNullOrWhiteSpace(categoria))
        {
            if (!Enum.TryParse<CategoriaCancelacion>(categoria.Trim(), ignoreCase: true, out var valor) ||
                !Enum.IsDefined(valor))
                throw new InvalidOperationException(MensajeCategoriaInvalida);
            categoriaElegida = valor;
        }
        else if (motivoLimpio is not null)
        {
            categoriaElegida = CategoriaCancelacion.Otro;
        }

        if (categoriaElegida is null)
        {
            if (obligatoria)
                throw new InvalidOperationException(MensajeMotivoRequerido);
            return (null, null);
        }

        if (categoriaElegida == CategoriaCancelacion.Otro)
        {
            if (motivoLimpio is null)
                throw new InvalidOperationException(MensajeMotivoOtroRequerido);
            return (CategoriaCancelacion.Otro, motivoLimpio);
        }

        return (categoriaElegida, categoriaElegida.ToString());
    }
}
