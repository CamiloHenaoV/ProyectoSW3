using CitasMedicas.Api.Modules.Configuration.Domain;
using CitasMedicas.Api.Shared.Infrastructure;
using MongoDB.Driver;

namespace CitasMedicas.Api.Modules.Configuration.Infrastructure;

public interface IParametrosCancelacionRepository
{
    Task<ParametrosCancelacion?> ObtenerAsync();
    Task GuardarAsync(ParametrosCancelacion parametros);
}

public class ParametrosCancelacionRepository : IParametrosCancelacionRepository
{
    private readonly IMongoCollection<ParametrosCancelacion> _coleccion;

    public ParametrosCancelacionRepository(IMongoContext context)
    {
        _coleccion = context.GetCollection<ParametrosCancelacion>("parametros_cancelacion");
    }

    public async Task<ParametrosCancelacion?> ObtenerAsync()
        => await _coleccion
            .Find(Builders<ParametrosCancelacion>.Filter.Eq(p => p.Id, ParametrosCancelacion.IdUnico))
            .FirstOrDefaultAsync();

    public async Task GuardarAsync(ParametrosCancelacion parametros)
    {
        parametros.Id = ParametrosCancelacion.IdUnico;
        await _coleccion.ReplaceOneAsync(
            Builders<ParametrosCancelacion>.Filter.Eq(p => p.Id, ParametrosCancelacion.IdUnico),
            parametros,
            new ReplaceOptions { IsUpsert = true });
    }
}
