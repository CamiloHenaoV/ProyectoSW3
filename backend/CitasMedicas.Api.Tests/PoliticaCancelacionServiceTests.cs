using CitasMedicas.Api.Modules.Configuration.Application.Dtos;
using CitasMedicas.Api.Modules.Configuration.Application.Services;
using CitasMedicas.Api.Modules.Configuration.Domain;
using CitasMedicas.Api.Modules.Configuration.Infrastructure;
using CitasMedicas.Api.Modules.Scheduling.Application.Policies;
using CitasMedicas.Api.Modules.Scheduling.Domain;
using Xunit;

namespace CitasMedicas.Api.Tests;

/// <summary>CR-01: el plazo de cancelación no está quemado en el código.</summary>
public class PoliticaCancelacionServiceTests
{
    private static readonly DateTimeOffset Ahora = new(2026, 3, 10, 15, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task SinConfiguracionGuardada_UsaElValorPorDefectoDe48Horas()
    {
        var service = new PoliticaCancelacionService(new FakeParametrosRepository());

        var politica = await service.ObtenerAsync();

        Assert.Equal(48, politica.HorasAnticipacion);
        Assert.Null(politica.FechaActualizacion);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(24)]
    [InlineData(72)]
    [InlineData(720)]
    public async Task ActualizarAsync_GuardaElNuevoPlazoYSeLeeEnLaSiguienteConsulta(int horas)
    {
        var repo = new FakeParametrosRepository();
        var service = new PoliticaCancelacionService(repo, new RelojFijo(Ahora));

        var resultado = await service.ActualizarAsync(new ActualizarPoliticaCancelacionRequest(horas), "admin");

        Assert.Equal(horas, resultado.HorasAnticipacion);
        Assert.Equal(horas, await service.ObtenerHorasAnticipacionAsync());
        Assert.Equal("admin", repo.Guardado!.ActualizadoPor);
        Assert.Equal(Ahora.UtcDateTime, repo.Guardado.FechaActualizacion);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(721)]
    public async Task ActualizarAsync_RechazaPlazosFueraDeRango(int horas)
    {
        var repo = new FakeParametrosRepository();
        var service = new PoliticaCancelacionService(repo);

        var ex = await Assert.ThrowsAsync<ArgumentException>(() =>
            service.ActualizarAsync(new ActualizarPoliticaCancelacionRequest(horas)));

        Assert.Contains("entre 1 y 720 horas", ex.Message);
        Assert.Null(repo.Guardado);
    }

    [Theory]
    [InlineData(1, "1 hora")]
    [InlineData(12, "12 horas")]
    [InlineData(24, "24 horas (1 día)")]
    [InlineData(48, "48 horas (2 días)")]
    [InlineData(36, "36 horas")]
    public void DescribirPlazo_MuestraHorasYDiasCuandoSonExactos(int horas, string esperado)
        => Assert.Equal(esperado, PoliticaCancelacion.DescribirPlazo(horas));

    [Fact]
    public void CumpleAnticipacion_UsaElPlazoRecibidoYNoUnValorFijo()
    {
        var fecha = new DateTime(2026, 3, 11, 0, 0, 0, DateTimeKind.Utc);
        var hora = new TimeSpan(10, 0, 0); // 24 horas después del "ahora" en Colombia

        Assert.True(PoliticaCancelacion.CumpleAnticipacion(fecha, hora, Ahora, 24));
        Assert.False(PoliticaCancelacion.CumpleAnticipacion(fecha, hora, Ahora, 25));
        Assert.False(PoliticaCancelacion.CumpleAnticipacion(fecha, hora, Ahora, ParametrosCancelacion.HorasPorDefecto));
    }

    [Fact]
    public void Categorias_SonLasDeLaSolicitudDelCliente()
        => Assert.Equal(
            new[] { CategoriaCancelacion.Viaje, CategoriaCancelacion.Salud, CategoriaCancelacion.Trabajo, CategoriaCancelacion.Otro },
            PoliticaCancelacion.Categorias);

    private sealed class FakeParametrosRepository : IParametrosCancelacionRepository
    {
        public ParametrosCancelacion? Guardado { get; private set; }

        public Task<ParametrosCancelacion?> ObtenerAsync() => Task.FromResult(Guardado);

        public Task GuardarAsync(ParametrosCancelacion parametros)
        {
            Guardado = parametros;
            return Task.CompletedTask;
        }
    }

    private sealed class RelojFijo(DateTimeOffset ahora) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => ahora;
    }
}
