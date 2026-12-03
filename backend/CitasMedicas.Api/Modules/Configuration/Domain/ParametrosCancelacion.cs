using MongoDB.Bson.Serialization.Attributes;

namespace CitasMedicas.Api.Modules.Configuration.Domain;

/// <summary>
/// CR-01: parámetros de la política de cancelación que el administrador puede cambiar
/// sin volver a desplegar. Se guarda un único documento con Id fijo.
/// </summary>
public class ParametrosCancelacion
{
    public const string IdUnico = "politica-cancelacion";
    public const int HorasPorDefecto = 48;
    public const int HorasMinimas = 1;
    public const int HorasMaximas = 720; // 30 días

    [BsonId]
    [BsonElement("_id")]
    public string Id { get; set; } = IdUnico;

    [BsonElement("HorasAnticipacion")]
    public int HorasAnticipacion { get; set; } = HorasPorDefecto;

    [BsonElement("FechaActualizacion")]
    public DateTime FechaActualizacion { get; set; } = DateTime.UtcNow;

    [BsonElement("ActualizadoPor")]
    [BsonIgnoreIfNull]
    public string? ActualizadoPor { get; set; }
}
