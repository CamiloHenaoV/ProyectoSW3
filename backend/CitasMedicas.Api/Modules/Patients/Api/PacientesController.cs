using CitasMedicas.Api.Modules.Patients.Application.Dtos;
using CitasMedicas.Api.Modules.Patients.Application.Interfaces;
using CitasMedicas.Api.Modules.Patients.Infrastructure;
using CitasMedicas.Api.Shared.Security;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CitasMedicas.Api.Modules.Patients.Api;

[ApiController]
[Route("api/pacientes")]
public class PacientesController : ControllerBase
{
    private readonly IPacienteService _pacienteService;

    public PacientesController(IPacienteService pacienteService)
    {
        _pacienteService = pacienteService;
    }

    [HttpGet("buscar")]
    [Authorize(Roles = $"{Roles.Agendador},{Roles.Administrador},{Roles.Medico},{Roles.Terapista}")]
    public async Task<ActionResult<List<PacienteResumenDto>>> BuscarPorDocumento(
        [FromQuery] string documento,
        [FromQuery] int limite = 8)
    {
        var pacientes = await _pacienteService.BuscarPorDocumentoAsync(documento, limite);
        return Ok(pacientes);
    }

    [HttpPost("registro")]
    [Authorize(Roles = Roles.Paciente)]
    public async Task<ActionResult<PacienteDto>> CompletarPerfil(
        [FromBody] CompletarPerfilPacienteRequest request)
    {
        if (request is null)
            return BadRequest(new { mensaje = "La solicitud es obligatoria." });

        var subjectId = User.FindFirstValue("sub") ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
        var email = User.FindFirstValue("email") ?? User.FindFirstValue(ClaimTypes.Email);
        if (string.IsNullOrWhiteSpace(subjectId) || string.IsNullOrWhiteSpace(email))
            return Unauthorized(new { mensaje = "La cuenta de Keycloak no incluye una identidad y correo válidos." });

        var nombres = User.FindFirstValue("given_name") ?? User.FindFirstValue(ClaimTypes.GivenName);
        var apellidos = User.FindFirstValue("family_name") ?? User.FindFirstValue(ClaimTypes.Surname);
        if (string.IsNullOrWhiteSpace(nombres) || string.IsNullOrWhiteSpace(apellidos))
            return BadRequest(new { mensaje = "La cuenta de Keycloak no incluye un nombre y apellido válidos." });

        var nombre = $"{nombres.Trim()} {apellidos.Trim()}";

        var emailVerified = bool.TryParse(User.FindFirstValue("email_verified"), out var verified) && verified;

        try
        {
            var paciente = await _pacienteService.CompletarPerfilKeycloakAsync(
                request,
                nombre,
                email,
                subjectId,
                emailVerified);
            return Ok(paciente);
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { mensaje = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { mensaje = ex.Message });
        }
    }

    [HttpGet("{id}")]
    [Authorize]
    public async Task<ActionResult<PacienteDto>> ObtenerPorId(string id)
    {
        var usuarioId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (User.IsInRole("Paciente") && usuarioId != id)
            return Forbid();

        var paciente = await _pacienteService.ObtenerPorIdAsync(id);
        return paciente is null ? NotFound() : Ok(paciente);
    }
}
