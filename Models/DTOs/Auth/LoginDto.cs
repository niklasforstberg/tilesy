using System.ComponentModel.DataAnnotations;

namespace Tilesy.Models.DTOs.Auth;

public record LoginDto([Required, EmailAddress] string Email, [Required] string Password);
