using System.Security.Claims;
using CitasMedicas.Api.Modules.Configuration.Application.Dtos;
using CitasMedicas.Api.Modules.Configuration.Application.Interfaces;
using CitasMedicas.Api.Shared.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CitasMedicas.Api.Modules.Configuration.Api;

/// <summary>CR-01: consulta y cambio del plazo mínimo de cancelación.</summary>
[ApiController]
[Route("api/politica-cancelacion")]
public class PoliticaCancelacionController : ControllerBase
{
    private readonly IPoliticaCancelacionService _politica;

    public PoliticaCancelacionController(IPoliticaCancelacionService politica)
    {
        _politica = politica;
    }

    /// <summary>Cualquier usuario autenticado puede ver el plazo vigente (el paciente lo necesita al cancelar).</summary>
    [HttpGet]
    [Authorize]
    public async Task<ActionResult<PoliticaCancelacionDto>> Obtener()
        => Ok(await _politica.ObtenerAsync());

    [HttpPut]
    [Authorize(Roles = Roles.Administrador)]
    public async Task<ActionResult<PoliticaCancelacionDto>> Actualizar([FromBody] ActualizarPoliticaCancelacionRequest request)
    {
        var usuario = User.FindFirstValue("preferred_username")
            ?? User.FindFirstValue(ClaimTypes.Name)
            ?? User.FindFirstValue("sub");
        return Ok(await _politica.ActualizarAsync(request, usuario));
    }
}
