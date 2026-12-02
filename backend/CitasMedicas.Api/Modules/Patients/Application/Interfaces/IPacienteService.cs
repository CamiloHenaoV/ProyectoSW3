using CitasMedicas.Api.Modules.Patients.Application.Dtos;

namespace CitasMedicas.Api.Modules.Patients.Application.Interfaces;

public interface IPacienteService
{
    Task<PacienteDto> CompletarPerfilKeycloakAsync(
        CompletarPerfilPacienteRequest request,
        string nombre,
        string email,
        string subjectId,
        bool emailVerified);
    Task<PacienteDto?> ObtenerPorIdAsync(string id);
    Task<PacienteDto?> ResolverIdentidadKeycloakAsync(string subjectId);
    Task<List<PacienteResumenDto>> BuscarPorDocumentoAsync(string prefijo, int limite);
}