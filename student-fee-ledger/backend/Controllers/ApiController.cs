
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using StackExchange.Redis;
using StudentLedger.Api.Data;
using StudentLedger.Api.DTOs;
using StudentLedger.Api.Models;
using StudentLedger.Api.Services;
using System.Globalization;
using System.Text.Json;

namespace StudentLedger.Api.Controllers;

[ApiController]
[Route("api")]
public class ApiController : ControllerBase
{
    private const string BranchesCacheKey = "branches:v2";
    private static readonly JsonSerializerOptions CacheJsonOptions =
        new(JsonSerializerDefaults.Web);

    private readonly AppDbContext _db;
    private readonly LedgerService _ledger;
    private readonly IConnectionMultiplexer _redis;
    private readonly ILogger<ApiController> _logger;

    public ApiController(
        AppDbContext db,
        LedgerService ledger,
        IConnectionMultiplexer redis,
        ILogger<ApiController> logger)
    {
        _db = db;
        _ledger = ledger;
        _redis = redis;
        _logger = logger;
    }

    // GET: /api/branches
    [HttpGet("branches")]
    public async Task<IActionResult> Branches()
    {
        try
        {
            var cache = _redis.GetDatabase();
            var value = await cache.StringGetAsync(BranchesCacheKey);

            if (value.HasValue)
                return Content(value.ToString(), "application/json");

            var data = await _db.Branches
                .OrderBy(x => x.Name)
                .ToListAsync();

            await cache.StringSetAsync(
                BranchesCacheKey,
                JsonSerializer.Serialize(data, CacheJsonOptions),
                TimeSpan.FromMinutes(5));

            return Ok(data);
        }
        catch (RedisException)
        {
            var data = await _db.Branches
                .OrderBy(x => x.Name)
                .ToListAsync();

            return Ok(data);
        }
    }

    // POST: /api/branches
    [HttpPost("branches")]
    public async Task<IActionResult> AddBranch(
        [FromBody] CreateBranchRequest request)
    {
        return await Run(async () =>
            Created("/api/branches",
                await _ledger.AddBranch(request.Name)));
    }

    // GET: /api/programs
    [HttpGet("programs")]
    public async Task<IActionResult> Programs()
    {
        var data = await _db.Programs
            .Include(x => x.Courses)
            .OrderBy(x => x.Name)
            .Select(p => new
            {
                p.Id,
                p.Name,
                Courses = p.Courses.Select(c => new
                {
                    c.Id,
                    c.Name,
                    c.Fee
                })
            })
            .ToListAsync();

        return Ok(data);
    }

    // POST: /api/programs
    [HttpPost("programs")]
    public async Task<IActionResult> AddProgram(
        [FromBody] CreateProgramRequest request)
    {
        return await Run(async () =>
        {
            var program = await _ledger.AddProgram(request);
            return Created("/api/programs", new
            {
                program.Id,
                program.Name,
                Courses = program.Courses.Select(c => new
                {
                    c.Id,
                    c.Name,
                    c.Fee
                })
            });
        });
    }

    // PATCH: /api/courses/{courseId}
    [HttpPatch("courses/{courseId:guid}")]
    public async Task<IActionResult> UpdateCourse(
        Guid courseId,
        [FromBody] UpdateCourseRequest request)
    {
        return await Run(async () =>
        {
            if (request.Fee < 0)
                throw new ArgumentException("Fee cannot be negative.");

            var course = await _db.Courses.FindAsync(courseId)
                ?? throw new KeyNotFoundException("Course not found.");

            course.Fee = request.Fee;

            await _db.SaveChangesAsync();

            return Ok(course);
        });
    }

    // POST: /api/students
    [HttpPost("students")]
    public async Task<IActionResult> AddStudent(
        [FromBody] CreateStudentRequest request)
    {
        return await Run(async () =>
        {
            var student = await _ledger.AddStudent(request);
            return Created($"/api/students/{student.Id}", new
            {
                student.Id,
                student.BranchId,
                student.ProgramId,
                student.Name,
                student.Mobile,
                student.TotalFee,
                student.TotalDiscount,
                student.TotalPayable
            });
        });
    }

    // GET: /api/students
    [HttpGet("students")]
    public async Task<IActionResult> Students(
        [FromQuery] string? search)
    {
        var query = _db.Students
            .Include(x => x.Program)
            .Include(x => x.Payments)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            query = query.Where(x =>
                x.Name.ToLower().Contains(search.ToLower()) ||
                x.Mobile.Contains(search));
        }

        var students = await query
            .OrderByDescending(x => x.AdmittedAt)
            .ToListAsync();

        var result = students.Select(s =>
        {
            var paid = s.Payments
                .Where(p => p.ReversedAt == null)
                .Sum(p => p.Amount);

            return new
            {
                s.Id,
                s.Name,
                s.Mobile,
                Program = s.Program!.Name,
                s.TotalPayable,
                Paid = paid,
                Due = s.TotalPayable - paid
            };
        });

        return Ok(result);
    }

    // GET: /api/students/{studentId}
    [HttpGet("students/{studentId:guid}")]
    public async Task<IActionResult> Student(Guid studentId)
    {
        return await Run(async () =>
            Ok(await _ledger.StudentDetails(studentId)));
    }

    // POST: /api/students/{studentId}/payments
    [HttpPost("students/{studentId:guid}/payments")]
    public async Task<IActionResult> Payment(
        Guid studentId,
        [FromBody] PaymentRequest request)
    {
        return await Run(async () =>
        {
            var payment = await _ledger.TakePayment(studentId, request);
            return Created("", new
            {
                payment.Id,
                payment.StudentId,
                payment.BranchId,
                payment.ReceiptNumber,
                payment.Amount,
                payment.ReceivedAt
            });
        });
    }

    // POST: /api/payments/{paymentId}/reversal
    [HttpPost("payments/{paymentId:guid}/reversal")]
    public async Task<IActionResult> Reverse(
        Guid paymentId,
        [FromBody] ReverseRequest request)
    {
        return await Run(async () =>
            Ok(await _ledger.Reverse(paymentId, request)));
    }

    // GET: /api/branches/{branchId}/collections
    [HttpGet("branches/{branchId:guid}/collections")]
    public async Task<IActionResult> Collections(
        Guid branchId,
        [FromQuery] string? date)
    {
        if (!DateOnly.TryParseExact(
                date,
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var parsedDate))
        {
            return BadRequest(new
            {
                error = "Date must use YYYY-MM-DD format."
            });
        }

        return await Run(async () =>
            Ok(await _ledger.Collections(branchId, parsedDate)));
    }

    private async Task<IActionResult> Run(
        Func<Task<IActionResult>> action)
    {
        try
        {
            return await action();
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { error = ex.Message });
        }
        catch (UnprocessableException ex)
        {
            return StatusCode(422, new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { error = ex.Message });
        }
        catch (DbUpdateException)
        {
            return Conflict(new
            {
                error = "The request conflicts with existing data."
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Unhandled error while processing {Method} {Path}",
                Request.Method,
                Request.Path);

            return StatusCode(500, new
            {
                error = "The server could not complete this request. Please try again."
            });
        }
    }
}
