using CitasMedicas.Api.Modules.Configuration.Application.Dtos;
using CitasMedicas.Api.Modules.Configuration.Application.Interfaces;
using CitasMedicas.Api.Modules.Patients.Domain;
using CitasMedicas.Api.Modules.Patients.Infrastructure;
using CitasMedicas.Api.Modules.Scheduling.Application.Dtos;
using CitasMedicas.Api.Modules.Scheduling.Application.Interfaces;
using CitasMedicas.Api.Modules.Scheduling.Application.Services;
using CitasMedicas.Api.Modules.Scheduling.Application.Strategies;
using CitasMedicas.Api.Modules.Scheduling.Domain;
using CitasMedicas.Api.Modules.Scheduling.Infrastructure;
using CitasMedicas.Api.Shared.Infrastructure;
using MongoDB.Driver;
using Xunit;

namespace CitasMedicas.Api.Tests;

public class CitaServiceTests
{
    [Fact]
    public async Task AgendarAsync_RecusaFechasPasadas()
    {
        var citaRepository = new FakeCitaRepository();
        var medicoRepository = new FakeMedicoRepository();
        var validMedicoId = "67f0d2e8b1d3a2d1f2b7b9f1";
        var configService = new FakeConfiguracionService(new ConfiguracionMedicoDto(
            "cfg-1",
            validMedicoId,
            new List<DayOfWeek> { DayOfWeek.Monday },
            new TimeSpan(9, 0, 0),
            new TimeSpan(10, 0, 0),
            60,
            2));
        var service = new CitaService(citaRepository, medicoRepository, configService, new FranjasFijasStrategy());

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.AgendarAsync("paciente-1", new AgendarCitaRequest(validMedicoId, DateTime.UtcNow.AddDays(-1), new TimeSpan(9, 0, 0))));

        Assert.Contains("pasadas", ex.Message);
    }

    [Fact]
    public async Task AgendarAsync_RecusaHorarioNoDisponible()
    {
        var validMedicoId = "67f0d2e8b1d3a2d1f2b7b9f2";
        var citaFecha = DateTime.UtcNow.AddDays(1).Date;
        var citaRepository = new FakeCitaRepository(new Cita
        {
            Id = "cita-1",
            MedicoId = validMedicoId,
            Fecha = citaFecha,
            HoraInicio = new TimeSpan(9, 0, 0),
            HoraFin = new TimeSpan(10, 0, 0),
            Estado = EstadoCita.Agendada,
            PacienteId = "paciente-otro"
        });
        var medicoRepository = new FakeMedicoRepository(new Medico { Id = validMedicoId, Nombre = "Dra. Gómez", Especialidad = "Cardiología" });
        var configService = new FakeConfiguracionService(new ConfiguracionMedicoDto(
            "cfg-1",
            validMedicoId,
            new List<DayOfWeek> { citaFecha.DayOfWeek },
            new TimeSpan(9, 0, 0),
            new TimeSpan(10, 0, 0),
            60,
            2));
        var service = new CitaService(citaRepository, medicoRepository, configService, new FranjasFijasStrategy());

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.AgendarAsync("paciente-1", new AgendarCitaRequest(validMedicoId, citaFecha, new TimeSpan(9, 0, 0))));

        Assert.Contains("disponible", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task AgendarAsync_RechazaMedicoInactivo()
    {
        var medicoId = "67f0d2e8b1d3a2d1f2b7b9f2";
        var citaFecha = DateTime.UtcNow.AddDays(1).Date;
        var medicoRepository = new FakeMedicoRepository(new Medico
        {
            Id = medicoId,
            Nombre = "Dra. Gómez",
            Especialidad = "Cardiología",
            Activo = false
        });
        var configService = new FakeConfiguracionService(new ConfiguracionMedicoDto(
            "cfg-1",
            medicoId,
            new List<DayOfWeek> { citaFecha.DayOfWeek },
            new TimeSpan(9, 0, 0),
            new TimeSpan(10, 0, 0),
            60,
            2));
        var service = new CitaService(
            new FakeCitaRepository(),
            medicoRepository,
            configService,
            new FranjasFijasStrategy());

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.AgendarAsync("paciente-1", new AgendarCitaRequest(medicoId, citaFecha, new TimeSpan(9, 0, 0))));

        Assert.Contains("inactivo", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ObtenerFranjasDisponiblesAsync_NoDevuelveFranjasParaMedicoInactivo()
    {
        var medicoId = "67f0d2e8b1d3a2d1f2b7b9f2";
        var configService = new FakeConfiguracionService(new ConfiguracionMedicoDto(
            "cfg-1",
            medicoId,
            new List<DayOfWeek> { DateTime.UtcNow.AddDays(1).DayOfWeek },
            new TimeSpan(9, 0, 0),
            new TimeSpan(10, 0, 0),
            60,
            2));
        var service = new CitaService(
            new FakeCitaRepository(),
            new FakeMedicoRepository(new Medico { Id = medicoId, Activo = false }),
            configService,
            new FranjasFijasStrategy());

        var franjas = await service.ObtenerFranjasDisponiblesAsync(medicoId, DateTime.UtcNow.AddDays(1));

        Assert.Empty(franjas);
    }

    [Fact]
    public async Task ListarPorMedicoYFechaAsync_DevuelveNombreDelPacienteEnLugarDeLaId()
    {
        var medicoId = "67f0d2e8b1d3a2d1f2b7b9f1";
        var pacienteId = "paciente-123";
        var citaFecha = DateTime.UtcNow.AddDays(1).Date;
        var citaRepository = new FakeCitaRepository(new Cita
        {
            Id = "cita-1",
            MedicoId = medicoId,
            Fecha = citaFecha,
            HoraInicio = new TimeSpan(9, 0, 0),
            HoraFin = new TimeSpan(10, 0, 0),
            Estado = EstadoCita.Agendada,
            PacienteId = pacienteId
        });
        var medicoRepository = new FakeMedicoRepository(new Medico { Id = medicoId, Nombre = "Dra. Gómez", Especialidad = "Cardiología" });
        var pacienteRepository = new FakePacienteRepository(new Paciente
        {
            Id = pacienteId,
            Nombre = "Ana López",
            DocumentoIdentidad = "1234567890",
            Email = "ana@test.com"
        });
        var configService = new FakeConfiguracionService(new ConfiguracionMedicoDto(
            "cfg-1",
            medicoId,
            new List<DayOfWeek> { citaFecha.DayOfWeek },
            new TimeSpan(9, 0, 0),
            new TimeSpan(10, 0, 0),
            60,
            2));
        var service = new CitaService(citaRepository, medicoRepository, pacienteRepository, configService, new FranjasFijasStrategy());

        var citas = await service.ListarPorMedicoYFechaAsync(medicoId, citaFecha);

        Assert.Equal("Ana López", citas[0].PacienteNombre);
        Assert.Equal(pacienteId, citas[0].PacienteId);
        Assert.Equal("1234567890", citas[0].PacienteDocumento);
    }

    [Fact]
    public async Task ListarPorMedicoYFechaAsync_ResuelveCitasExistentesPorSubjectDeKeycloak()
    {
        const string subjectId = "keycloak-subject-123";
        const string medicoId = "medico-123";
        var fecha = DateTime.UtcNow.AddDays(1).Date;
        var paciente = new Paciente
        {
            Id = "67f0d2e8b1d3a2d1f2b7b9f1",
            KeycloakSubjectId = subjectId,
            Nombre = "Ana López",
            DocumentoIdentidad = "1234567890"
        };
        var citaRepository = new FakeCitaRepository(new Cita
        {
            Id = "cita-legacy",
            MedicoId = medicoId,
            Fecha = fecha,
            HoraInicio = new TimeSpan(9, 0, 0),
            HoraFin = new TimeSpan(9, 30, 0),
            Estado = EstadoCita.Agendada,
            PacienteId = subjectId
        });
        var service = new CitaService(
            citaRepository,
            new FakeMedicoRepository(new Medico { Id = medicoId, Nombre = "Dra. Gómez" }),
            new FakePacienteRepository(paciente),
            new FakeConfiguracionService(new ConfiguracionMedicoDto(
                "cfg-1", medicoId, new List<DayOfWeek> { fecha.DayOfWeek },
                new TimeSpan(9, 0, 0), new TimeSpan(10, 0, 0), 30, 2)),
            new FranjasFijasStrategy());

        var cita = Assert.Single(await service.ListarPorMedicoYFechaAsync(medicoId, fecha));

        Assert.Equal("Ana López", cita.PacienteNombre);
        Assert.Equal("1234567890", cita.PacienteDocumento);
    }

    [Fact]
    public async Task ListarPorDocumentoAsync_DevuelveHistorialConDatosDelPacienteYMedico()
    {
        const string pacienteId = "paciente-123";
        const string medicoId = "medico-123";
        var paciente = new Paciente
        {
            Id = pacienteId,
            Nombre = "Ana López",
            DocumentoIdentidad = "1234567890"
        };
        var citaRepository = new FakeCitaRepository(new Cita
        {
            Id = "cita-1",
            MedicoId = medicoId,
            Fecha = new DateTime(2026, 10, 10, 0, 0, 0, DateTimeKind.Utc),
            HoraInicio = new TimeSpan(9, 0, 0),
            HoraFin = new TimeSpan(10, 0, 0),
            Estado = EstadoCita.Atendida,
            PacienteId = pacienteId
        });
        var service = new CitaService(
            citaRepository,
            new FakeMedicoRepository(new Medico { Id = medicoId, Nombre = "Dra. Gómez" }),
            new FakePacienteRepository(paciente),
            new FakeConfiguracionService(new ConfiguracionMedicoDto(
                "cfg-1", medicoId, new List<DayOfWeek> { DayOfWeek.Monday },
                new TimeSpan(9, 0, 0), new TimeSpan(10, 0, 0), 60, 2)),
            new FranjasFijasStrategy());

        var historial = await service.ListarPorDocumentoAsync("1234567890");

        var cita = Assert.Single(historial!);
        Assert.Equal("Ana López", cita.PacienteNombre);
        Assert.Equal("1234567890", cita.PacienteDocumento);
        Assert.Equal("Dra. Gómez", cita.NombreMedico);
        Assert.Equal(EstadoCita.Atendida.ToString(), cita.Estado);
    }

    [Fact]
    public async Task ListarPorDocumentoAsync_DevuelveNullSiNoExistePaciente()
    {
        var service = new CitaService(
            new FakeCitaRepository(),
            new FakeMedicoRepository(),
            new FakePacienteRepository(),
            new FakeConfiguracionService(new ConfiguracionMedicoDto(
                "cfg-1", "medico-1", new List<DayOfWeek> { DayOfWeek.Monday },
                new TimeSpan(9, 0, 0), new TimeSpan(10, 0, 0), 60, 2)),
            new FranjasFijasStrategy());

        var historial = await service.ListarPorDocumentoAsync("1234567890");

        Assert.Null(historial);
    }

    [Fact]
    public async Task ListarPorPacienteAsync_DevuelveNombreDelMedico()
    {
        const string pacienteId = "paciente-123";
        const string medicoId = "medico-123";
        var citaRepository = new FakeCitaRepository(new Cita
        {
            Id = "cita-1",
            MedicoId = medicoId,
            Estado = EstadoCita.Agendada,
            PacienteId = pacienteId
        });
        var medicoRepository = new FakeMedicoRepository(new Medico
        {
            Id = medicoId,
            Nombre = "Dra. Gómez",
            Especialidad = "Cardiología"
        });
        var service = new CitaService(
            citaRepository,
            medicoRepository,
            new FakeConfiguracionService(new ConfiguracionMedicoDto(
                "cfg-1", medicoId, new List<DayOfWeek> { DayOfWeek.Monday },
                new TimeSpan(9, 0, 0), new TimeSpan(10, 0, 0), 60, 2)),
            new FranjasFijasStrategy());

        var citas = await service.ListarPorPacienteAsync(pacienteId);

        Assert.Single(citas);
        Assert.Equal("Dra. Gómez", citas[0].NombreMedico);
    }

    private static readonly DateTimeOffset AhoraFijo = new(2026, 3, 10, 15, 0, 0, TimeSpan.Zero);
    private const string MotivoValido = "Tengo un viaje y no puedo asistir";

    private static Cita CitaAgendada(DateTime inicioLocal, string pacienteId = "paciente-1", EstadoCita estado = EstadoCita.Agendada)
        => new()
        {
            Id = "cita-1",
            Estado = estado,
            PacienteId = pacienteId,
            Fecha = DateTime.SpecifyKind(inicioLocal.Date, DateTimeKind.Utc),
            HoraInicio = inicioLocal.TimeOfDay
        };

    private static CitaService ServicioConReloj(Cita cita)
        => CrearServicio(new FakeCitaRepository(cita), new RelojFijo(AhoraFijo));

    [Fact]
    public async Task CancelarAsync_PacienteConMotivoYAnticipacion_CancelaYGuardaMotivo()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 15, 10, 0, 0));
        var service = ServicioConReloj(cita);

        var resultado = await service.CancelarAsync(cita.Id, "paciente-1", null, "  " + MotivoValido + "  ");

        Assert.True(resultado);
        Assert.Equal(EstadoCita.Cancelada, cita.Estado);
        Assert.Equal(MotivoValido, cita.MotivoCancelacion);
        Assert.Equal(AhoraFijo.UtcDateTime, cita.FechaCancelacion);
    }

    [Fact]
    public async Task CancelarAsync_PacienteExactamenteA48Horas_EsPermitido()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 12, 10, 0, 0));
        var service = ServicioConReloj(cita);

        var resultado = await service.CancelarAsync(cita.Id, "paciente-1", null, MotivoValido);

        Assert.True(resultado);
        Assert.Equal(EstadoCita.Cancelada, cita.Estado);
    }

    [Fact]
    public async Task CancelarAsync_PacienteUnMinutoAntesDelLimite_EsRechazado()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 12, 9, 59, 0));
        var service = ServicioConReloj(cita);

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CancelarAsync(cita.Id, "paciente-1", null, MotivoValido));

        Assert.Contains("2 días", ex.Message);
        Assert.Equal(EstadoCita.Agendada, cita.Estado);
        Assert.Null(cita.MotivoCancelacion);
        Assert.Null(cita.FechaCancelacion);
    }

    [Fact]
    public async Task CancelarAsync_PacienteUnMinutoDespuesDelLimite_EsPermitido()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 12, 10, 1, 0));
        var service = ServicioConReloj(cita);

        Assert.True(await service.CancelarAsync(cita.Id, "paciente-1", null, MotivoValido));
    }

    [Theory]
    [InlineData(2026, 3, 11, 10, 0)]
    [InlineData(2026, 3, 10, 16, 0)]
    [InlineData(2026, 3, 9, 10, 0)]
    public async Task CancelarAsync_PacienteConMenosDeDosDias_EsRechazado(int anio, int mes, int dia, int hora, int minuto)
    {
        var cita = CitaAgendada(new DateTime(anio, mes, dia, hora, minuto, 0));
        var service = ServicioConReloj(cita);

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CancelarAsync(cita.Id, "paciente-1", null, MotivoValido));

        Assert.Contains("2 días", ex.Message);
        Assert.Equal(EstadoCita.Agendada, cita.Estado);
    }

    [Fact]
    public async Task CancelarAsync_CalculaElPlazoEnHoraDeColombiaYNoEnUtc()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 12, 12, 0, 0));
        var service = ServicioConReloj(cita);

        Assert.True(await service.CancelarAsync(cita.Id, "paciente-1", null, MotivoValido));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("    ")]
    public async Task CancelarAsync_PacienteSinMotivo_EsRechazado(string? motivo)
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0));
        var service = ServicioConReloj(cita);

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CancelarAsync(cita.Id, "paciente-1", null, motivo));

        Assert.Contains("justificación", ex.Message);
        Assert.Equal(EstadoCita.Agendada, cita.Estado);
        Assert.Null(cita.MotivoCancelacion);
    }

    [Fact]
    public async Task CancelarAsync_MotivoDe500CaracteresEsValidoYDe501EsRechazado()
    {
        var citaValida = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0));
        Assert.True(await ServicioConReloj(citaValida)
            .CancelarAsync(citaValida.Id, "paciente-1", null, new string('a', 500)));

        var citaLarga = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0));
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            ServicioConReloj(citaLarga).CancelarAsync(citaLarga.Id, "paciente-1", null, new string('a', 501)));
        Assert.Equal(EstadoCita.Agendada, citaLarga.Estado);
    }

    [Fact]
    public async Task CancelarAsync_PacienteIdentificadoPorSubjectDeKeycloak_PuedeCancelarSuCita()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0), pacienteId: "sub-keycloak-1");
        var service = ServicioConReloj(cita);

        var resultado = await service.CancelarAsync(cita.Id, "paciente-1", "sub-keycloak-1", MotivoValido);

        Assert.True(resultado);
        Assert.Equal(EstadoCita.Cancelada, cita.Estado);
    }

    [Fact]
    public async Task CancelarAsync_RechazaCitaDeOtroPaciente()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0), pacienteId: "paciente-2");
        var service = ServicioConReloj(cita);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.CancelarAsync(cita.Id, "paciente-1", null, MotivoValido));
        Assert.Equal(EstadoCita.Agendada, cita.Estado);
    }

    [Fact]
    public async Task CancelarAsync_PersonalPuedeCancelarSinMotivoNiPlazo()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 10, 11, 0, 0), pacienteId: "paciente-2");
        var service = ServicioConReloj(cita);

        var resultado = await service.CancelarAsync(cita.Id, null);

        Assert.True(resultado);
        Assert.Equal(EstadoCita.Cancelada, cita.Estado);
        Assert.Null(cita.MotivoCancelacion);
        Assert.Equal(AhoraFijo.UtcDateTime, cita.FechaCancelacion);
    }

    [Fact]
    public async Task CancelarAsync_PersonalConservaElMotivoSiLoIndica()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 10, 11, 0, 0), pacienteId: "paciente-2");
        var service = ServicioConReloj(cita);

        await service.CancelarAsync(cita.Id, null, null, "Médico en incapacidad");

        Assert.Equal("Médico en incapacidad", cita.MotivoCancelacion);
    }

    [Fact]
    public async Task CancelarAsync_DevuelveFalsoSiLaCitaNoExiste()
    {
        var service = CrearServicio(new FakeCitaRepository(), new RelojFijo(AhoraFijo));

        Assert.False(await service.CancelarAsync("no-existe", "paciente-1", null, MotivoValido));
    }

    [Theory]
    [InlineData(EstadoCita.Cancelada)]
    [InlineData(EstadoCita.Atendida)]
    public async Task CancelarAsync_RechazaCitasYaCanceladasOAtendidas(EstadoCita estado)
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0), estado: estado);
        var service = ServicioConReloj(cita);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CancelarAsync(cita.Id, "paciente-1", null, MotivoValido));
    }

    [Fact]
    public async Task ListarPorPaciente_IncluyeElMotivoDeCancelacion()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0));
        var service = ServicioConReloj(cita);
        await service.CancelarAsync(cita.Id, "paciente-1", null, MotivoValido);

        var citas = await service.ListarPorPacienteAsync("paciente-1");

        Assert.Equal(MotivoValido, Assert.Single(citas).MotivoCancelacion);
    }

    // ---------------------------------------------------------------- CR-01: plazo configurable

    private static CitaService ServicioConPlazo(Cita cita, IPoliticaCancelacionService politica)
        => new(
            new FakeCitaRepository(cita),
            new FakeMedicoRepository(),
            null,
            new FakeConfiguracionService(new ConfiguracionMedicoDto(
                "cfg-1", "medico-1", new List<DayOfWeek> { DayOfWeek.Monday },
                new TimeSpan(9, 0, 0), new TimeSpan(10, 0, 0), 60, 2)),
            new FranjasFijasStrategy(),
            new RelojFijo(AhoraFijo),
            politica);

    // Ahora fijo: 10/03/2026 10:00 en Colombia.
    [Theory]
    [InlineData(1, 2026, 3, 10, 11, 0, true)]
    [InlineData(1, 2026, 3, 10, 10, 30, false)]
    [InlineData(24, 2026, 3, 11, 10, 0, true)]
    [InlineData(24, 2026, 3, 11, 9, 59, false)]
    [InlineData(48, 2026, 3, 12, 10, 0, true)]
    [InlineData(48, 2026, 3, 11, 10, 0, false)]
    [InlineData(72, 2026, 3, 13, 10, 0, true)]
    [InlineData(72, 2026, 3, 12, 10, 0, false)]
    public async Task CancelarAsync_AplicaElPlazoConfigurado(
        int horas, int anio, int mes, int dia, int hora, int minuto, bool permitido)
    {
        var cita = CitaAgendada(new DateTime(anio, mes, dia, hora, minuto, 0));
        var service = ServicioConPlazo(cita, new FakePoliticaCancelacion(horas));

        if (permitido)
        {
            Assert.True(await service.CancelarAsync(cita.Id, "paciente-1", null, null, "Viaje"));
            Assert.Equal(EstadoCita.Cancelada, cita.Estado);
        }
        else
        {
            var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                service.CancelarAsync(cita.Id, "paciente-1", null, null, "Viaje"));
            Assert.Contains($"{horas} hora", ex.Message);
            Assert.Equal(EstadoCita.Agendada, cita.Estado);
        }
    }

    [Fact]
    public async Task CancelarAsync_ElMensajeMuestraElPlazoVigente()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 12, 10, 0, 0));
        var service = ServicioConPlazo(cita, new FakePoliticaCancelacion(72));

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CancelarAsync(cita.Id, "paciente-1", null, null, "Trabajo"));

        Assert.Equal("Solo puedes cancelar una cita con al menos 72 horas (3 días) de anticipación.", ex.Message);
    }

    [Fact]
    public async Task CancelarAsync_SiElAdministradorCambiaElPlazo_AplicaDeInmediato()
    {
        // La cita está a 26 horas: con 48 h se rechaza; con 24 h se permite, sin crear otro servicio.
        var cita = CitaAgendada(new DateTime(2026, 3, 11, 12, 0, 0));
        var politica = new FakePoliticaCancelacion(48);
        var service = ServicioConPlazo(cita, politica);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CancelarAsync(cita.Id, "paciente-1", null, null, "Salud"));

        politica.Horas = 24;

        Assert.True(await service.CancelarAsync(cita.Id, "paciente-1", null, null, "Salud"));
        Assert.Equal(EstadoCita.Cancelada, cita.Estado);
    }

    [Theory]
    [InlineData("Viaje")]
    [InlineData("Salud")]
    [InlineData("Trabajo")]
    [InlineData("trabajo")]
    public async Task CancelarAsync_JustificacionDeLaLista_NoNecesitaTexto(string categoria)
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0));
        var service = ServicioConReloj(cita);

        Assert.True(await service.CancelarAsync(cita.Id, "paciente-1", null, null, categoria));

        var esperada = Enum.Parse<CategoriaCancelacion>(categoria, ignoreCase: true);
        Assert.Equal(esperada, cita.CategoriaCancelacion);
        Assert.Equal(esperada.ToString(), cita.MotivoCancelacion);
    }

    [Fact]
    public async Task CancelarAsync_Otro_GuardaElMotivoEscrito()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0));
        var service = ServicioConReloj(cita);

        Assert.True(await service.CancelarAsync(cita.Id, "paciente-1", null, "  Calamidad doméstica  ", "Otro"));

        Assert.Equal(CategoriaCancelacion.Otro, cita.CategoriaCancelacion);
        Assert.Equal("Calamidad doméstica", cita.MotivoCancelacion);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    public async Task CancelarAsync_OtroSinMotivo_EsRechazado(string? motivo)
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0));
        var service = ServicioConReloj(cita);

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CancelarAsync(cita.Id, "paciente-1", null, motivo, "Otro"));

        Assert.Contains("«Otro»", ex.Message);
        Assert.Equal(EstadoCita.Agendada, cita.Estado);
    }

    [Fact]
    public async Task CancelarAsync_CategoriaFueraDeLaLista_EsRechazada()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 20, 10, 0, 0));
        var service = ServicioConReloj(cita);

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CancelarAsync(cita.Id, "paciente-1", null, null, "Vacaciones"));

        Assert.Contains("Viaje, Salud, Trabajo u Otro", ex.Message);
        Assert.Equal(EstadoCita.Agendada, cita.Estado);
    }

    [Fact]
    public async Task CancelarAsync_PersonalPuedeIndicarCategoriaSinPlazo()
    {
        var cita = CitaAgendada(new DateTime(2026, 3, 10, 11, 0, 0), pacienteId: "paciente-2");
        var service = ServicioConPlazo(cita, new FakePoliticaCancelacion(72));

        Assert.True(await service.CancelarAsync(cita.Id, null, null, null, "Trabajo"));
        Assert.Equal(CategoriaCancelacion.Trabajo, cita.CategoriaCancelacion);
    }

    private sealed class FakePoliticaCancelacion(int horas) : IPoliticaCancelacionService
    {
        public int Horas { get; set; } = horas;

        public Task<PoliticaCancelacionDto> ObtenerAsync()
            => Task.FromResult(new PoliticaCancelacionDto(Horas, null));

        public Task<int> ObtenerHorasAnticipacionAsync() => Task.FromResult(Horas);

        public Task<PoliticaCancelacionDto> ActualizarAsync(ActualizarPoliticaCancelacionRequest request, string? actualizadoPor = null)
        {
            Horas = request.HorasAnticipacion;
            return ObtenerAsync();
        }
    }

    [Fact]
    public async Task ReagendarAsync_ActualizaFechaYHoraUsandoFranjaDisponible()
    {
        var nuevaFecha = DateTime.UtcNow.Date.AddDays(2);
        var cita = new Cita
        {
            Id = "cita-1",
            MedicoId = "medico-1",
            Fecha = DateTime.UtcNow.Date.AddDays(1),
            HoraInicio = new TimeSpan(9, 0, 0),
            HoraFin = new TimeSpan(10, 0, 0),
            Estado = EstadoCita.Agendada,
            PacienteId = "paciente-1"
        };
        var service = new CitaService(
            new FakeCitaRepository(cita),
            new FakeMedicoRepository(new Medico { Id = "medico-1", Nombre = "Dra. Gómez" }),
            new FakeConfiguracionService(new ConfiguracionMedicoDto(
                "cfg-1", "medico-1", new List<DayOfWeek> { nuevaFecha.DayOfWeek },
                new TimeSpan(9, 0, 0), new TimeSpan(11, 0, 0), 60, 4)),
            new FranjasFijasStrategy());

        var resultado = await service.ReagendarAsync(
            cita.Id,
            "paciente-1",
            new ReagendarCitaRequest(nuevaFecha, new TimeSpan(10, 0, 0)));

        Assert.NotNull(resultado);
        Assert.Equal(nuevaFecha, cita.Fecha);
        Assert.Equal(new TimeSpan(10, 0, 0), cita.HoraInicio);
        Assert.Equal(new TimeSpan(11, 0, 0), cita.HoraFin);
    }

    [Fact]
    public async Task ReagendarAsync_RechazaCitaDeOtroPaciente()
    {
        var cita = new Cita { Id = "cita-1", Estado = EstadoCita.Agendada, PacienteId = "paciente-2" };
        var service = CrearServicio(new FakeCitaRepository(cita));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.ReagendarAsync(
                cita.Id,
                "paciente-1",
                new ReagendarCitaRequest(DateTime.UtcNow.Date.AddDays(2), new TimeSpan(9, 0, 0))));
    }

    [Fact]
    public async Task ReagendarAsync_RechazaHorarioOcupado()
    {
        var nuevaFecha = DateTime.UtcNow.Date.AddDays(2);
        var cita = new Cita
        {
            Id = "cita-1",
            MedicoId = "medico-1",
            Fecha = DateTime.UtcNow.Date.AddDays(1),
            Estado = EstadoCita.Agendada,
            PacienteId = "paciente-1"
        };
        var citaOcupada = new Cita
        {
            Id = "cita-2",
            MedicoId = "medico-1",
            Fecha = nuevaFecha,
            HoraInicio = new TimeSpan(9, 0, 0),
            Estado = EstadoCita.Agendada,
            PacienteId = "paciente-2"
        };
        var service = new CitaService(
            new FakeCitaRepository(cita, citaOcupada),
            new FakeMedicoRepository(new Medico { Id = "medico-1" }),
            new FakeConfiguracionService(new ConfiguracionMedicoDto(
                "cfg-1", "medico-1", new List<DayOfWeek> { nuevaFecha.DayOfWeek },
                new TimeSpan(9, 0, 0), new TimeSpan(11, 0, 0), 60, 4)),
            new FranjasFijasStrategy());

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ReagendarAsync(
                cita.Id,
                "paciente-1",
                new ReagendarCitaRequest(nuevaFecha, new TimeSpan(9, 0, 0))));
    }

    [Fact]
    public async Task ReagendarAsync_RechazaFechaMasAllaDeSemanasHabilitadas()
    {
        var fechaFueraDeVentana = DateTime.UtcNow.Date.AddDays(8);
        var cita = new Cita
        {
            Id = "cita-1",
            MedicoId = "medico-1",
            Fecha = DateTime.UtcNow.Date.AddDays(1),
            Estado = EstadoCita.Agendada,
            PacienteId = "paciente-1"
        };
        var service = new CitaService(
            new FakeCitaRepository(cita),
            new FakeMedicoRepository(new Medico { Id = "medico-1", Nombre = "Dra. Gómez" }),
            new FakeConfiguracionService(new ConfiguracionMedicoDto(
                "cfg-1", "medico-1", new List<DayOfWeek> { fechaFueraDeVentana.DayOfWeek },
                new TimeSpan(9, 0, 0), new TimeSpan(11, 0, 0), 60, 1)),
            new FranjasFijasStrategy());

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ReagendarAsync(
                cita.Id,
                "paciente-1",
                new ReagendarCitaRequest(fechaFueraDeVentana, new TimeSpan(9, 0, 0))));

        Assert.Contains("1 semanas habilitadas", ex.Message);
        Assert.Equal(DateTime.UtcNow.Date.AddDays(1), cita.Fecha);
    }

    [Fact]
    public async Task EliminarAsync_DevuelveFalseCuandoLaCitaNoExiste()
    {
        var service = CrearServicio(new FakeCitaRepository());

        var resultado = await service.EliminarAsync("cita-inexistente");

        Assert.False(resultado);
    }

    [Fact]
    public async Task EliminarAsync_EliminaLaCitaExistente()
    {
        var service = CrearServicio(new FakeCitaRepository(new Cita { Id = "cita-1" }));

        var resultado = await service.EliminarAsync("cita-1");

        Assert.True(resultado);
    }

    private static CitaService CrearServicio(FakeCitaRepository citaRepository, TimeProvider? reloj = null)
        => new(
            citaRepository,
            new FakeMedicoRepository(),
            null,
            new FakeConfiguracionService(new ConfiguracionMedicoDto(
                "cfg-1", "medico-1", new List<DayOfWeek> { DayOfWeek.Monday },
                new TimeSpan(9, 0, 0), new TimeSpan(10, 0, 0), 60, 2)),
            new FranjasFijasStrategy(),
            reloj);

    private sealed class RelojFijo(DateTimeOffset ahora) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => ahora;
    }

    private sealed class FakeCitaRepository : ICitaRepository
    {
        private readonly List<Cita> _citas;

        public FakeCitaRepository(params Cita[] citas) => _citas = citas.ToList();

        public Task<List<Cita>> GetAllAsync(FilterDefinition<Cita>? filter = null) => Task.FromResult(_citas.ToList());
        public Task<Cita?> GetByIdAsync(string id) => Task.FromResult(_citas.FirstOrDefault(c => c.Id == id));
        public Task<Cita?> FindOneAsync(FilterDefinition<Cita> filter) => Task.FromResult(_citas.FirstOrDefault());
        public Task CreateAsync(Cita entity)
        {
            _citas.Add(entity);
            return Task.CompletedTask;
        }

        public Task<bool> UpdateAsync(string id, Cita entity)
        {
            var index = _citas.FindIndex(c => c.Id == id);
            if (index < 0)
                return Task.FromResult(false);

            _citas[index] = entity;
            return Task.FromResult(true);
        }

        public Task<bool> DeleteAsync(string id)
        {
            var cita = _citas.FirstOrDefault(c => c.Id == id);
            return Task.FromResult(cita is not null && _citas.Remove(cita));
        }
    }

    private sealed class FakeMedicoRepository : IMedicoRepository
    {
        private readonly Medico? _medico;

        public FakeMedicoRepository(Medico? medico = null) => _medico = medico;

        public Task<List<Medico>> GetAllAsync(FilterDefinition<Medico>? filter = null) => Task.FromResult(_medico is null ? new List<Medico>() : new List<Medico> { _medico });
        public Task<Medico?> GetByIdAsync(string id) => Task.FromResult(_medico);
        public Task<Medico?> FindOneAsync(FilterDefinition<Medico> filter) => Task.FromResult(_medico);
        public Task CreateAsync(Medico entity) => Task.CompletedTask;
        public Task<bool> UpdateAsync(string id, Medico entity) => Task.FromResult(true);
        public Task<bool> DeleteAsync(string id) => Task.FromResult(true);
    }

    private sealed class FakeConfiguracionService : IConfiguracionService
    {
        private readonly ConfiguracionMedicoDto _config;

        public FakeConfiguracionService(ConfiguracionMedicoDto config) => _config = config;

        public Task<ConfiguracionMedicoDto?> ObtenerPorMedicoAsync(string medicoId) => Task.FromResult<ConfiguracionMedicoDto?>(_config);
        public Task<List<ConfiguracionMedicoDto>> ListarAsync() => Task.FromResult(new List<ConfiguracionMedicoDto> { _config });
        public Task<ConfiguracionMedicoDto> GuardarAsync(GuardarConfiguracionRequest request) => Task.FromResult(_config);
        public Task<bool> EliminarAsync(string medicoId) => Task.FromResult(true);
    }

    private sealed class FakePacienteRepository : IPacienteRepository
    {
        private readonly Paciente? _paciente;

        public FakePacienteRepository(Paciente? paciente = null) => _paciente = paciente;

        public Task<List<Paciente>> GetAllAsync(FilterDefinition<Paciente>? filter = null) => Task.FromResult(_paciente is null ? new List<Paciente>() : new List<Paciente> { _paciente });
        public Task<Paciente?> GetByIdAsync(string id) => Task.FromResult(_paciente?.Id == id ? _paciente : null);
        public Task<Paciente?> FindOneAsync(FilterDefinition<Paciente> filter) => Task.FromResult<Paciente?>(null);
        public Task<Paciente?> BuscarPorEmailAsync(string email)
            => Task.FromResult(_paciente?.Email == email ? _paciente : null);
        public Task<List<Paciente>> BuscarPorDocumentoAsync(string prefijo, int limite)
            => Task.FromResult(_paciente is not null && _paciente.DocumentoIdentidad.StartsWith(prefijo, StringComparison.Ordinal)
                ? new List<Paciente> { _paciente }.Take(limite).ToList()
                : new List<Paciente>());
        public Task<Paciente?> BuscarPorDocumentoExactoAsync(string documento)
            => Task.FromResult(_paciente?.DocumentoIdentidad == documento ? _paciente : null);
        public Task<Paciente?> BuscarPorSubjectKeycloakAsync(string subjectId)
            => Task.FromResult(_paciente?.KeycloakSubjectId == subjectId ? _paciente : null);
        public Task<bool> VincularIdentidadKeycloakAsync(string pacienteId, string subjectId)
        {
            if (_paciente?.Id != pacienteId ||
                (_paciente.KeycloakSubjectId is not null && _paciente.KeycloakSubjectId != subjectId))
                return Task.FromResult(false);

            _paciente.KeycloakSubjectId = subjectId;
            return Task.FromResult(true);
        }
        public Task<bool> VincularPerfilKeycloakAsync(
            string pacienteId,
            string subjectId,
            string email,
            string nombre,
            string documento,
            string telefono)
        {
            if (_paciente?.Id != pacienteId ||
                _paciente.Email != email ||
                (_paciente.KeycloakSubjectId is not null && _paciente.KeycloakSubjectId != subjectId))
                return Task.FromResult(false);

            _paciente.KeycloakSubjectId = subjectId;
            _paciente.PasswordHash = string.Empty;
            _paciente.Nombre = nombre;
            _paciente.DocumentoIdentidad = documento;
            _paciente.Telefono = telefono;
            return Task.FromResult(true);
        }
        public Task CreateAsync(Paciente entity) => Task.CompletedTask;
        public Task<bool> UpdateAsync(string id, Paciente entity) => Task.FromResult(true);
        public Task<bool> DeleteAsync(string id) => Task.FromResult(true);
    }
}
