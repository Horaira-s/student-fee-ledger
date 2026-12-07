
using Microsoft.AspNetCore.Mvc.ApplicationParts;
using Microsoft.EntityFrameworkCore;
using StackExchange.Redis;
using StudentLedger.Api.Controllers;
using StudentLedger.Api.Data;
using StudentLedger.Api.Services;
using StudentLedger.Api.Models;

var builder = WebApplication.CreateBuilder(args);

// 1. PostgreSQL configuration
var connection =
    Environment.GetEnvironmentVariable("POSTGRES_CONNECTION")
    ?? "Host=localhost;Port=5432;Database=studentledger;Username=postgres;Password=postgres";

builder.Services.AddDbContext<AppDbContext>(options =>
{
    options.UseNpgsql(connection);
});

// 2. Redis configuration
var redisConnection =
    Environment.GetEnvironmentVariable("REDIS_CONNECTION")
    ?? "localhost:6380,abortConnect=false";

builder.Services.AddSingleton<IConnectionMultiplexer>(_ =>
{
    var options = ConfigurationOptions.Parse(redisConnection);
    options.AbortOnConnectFail = false;
    return ConnectionMultiplexer.Connect(options);
});

// 3. Application services
builder.Services.AddScoped<LedgerService>();

// 4. Explicit controller registration
builder.Services
    .AddControllers()
    .AddApplicationPart(typeof(ApiController).Assembly);

// 5. CORS configuration
builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        policy
            .AllowAnyOrigin()
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

// 6. Build application
var app = builder.Build();

// 7. Middleware
app.UseCors("FrontendPolicy");

// 8. Health endpoint
app.MapGet("/health", () =>
{
    return Results.Ok(new
    {
        status = "ok",
        application = "Student Fee & Due Ledger",
        database = "PostgreSQL",
        cache = "Redis"
    });
});

// 9. Map controller endpoints
app.MapControllers();

// 10. Display registered routes
app.Lifetime.ApplicationStarted.Register(() =>
{
    Console.WriteLine("\nREGISTERED API ROUTES:");

    var endpointSource =
        app.Services.GetRequiredService<
            Microsoft.AspNetCore.Routing.EndpointDataSource>();

    foreach (var endpoint in endpointSource.Endpoints)
    {
        Console.WriteLine(endpoint.DisplayName);
    }
});

// 11. Initialize database
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider
        .GetRequiredService<AppDbContext>();

    await db.Database.EnsureCreatedAsync();

    if (!await db.Branches.AnyAsync())
    {
        var branches = new[]
        {
            ("Dhaka", "01"),
            ("Rajshahi", "02"),
            ("Chittagong", "03"),
            ("Rangpur", "04"),
            ("Sylhet", "05"),
            ("Mymensingh", "06"),
            ("Barisal", "07"),
            ("Khulna", "08"),
            ("Cumilla", "09")
        };

        db.Branches.AddRange(branches.Select(x => new Branch
        {
            Name = x.Item1,
            Code = x.Item2,
            NextReceiptSequence = 1
        }));
    }

    if (!await db.Programs.AnyAsync())
    {
        db.Programs.AddRange(
            CreateProgram("Fall-2026", 12000, 15000, 10000),
            CreateProgram("Spring-2027", 12000, 15000, 10000),
            CreateProgram("Summer-2027", 12500, 15500, 10500),
            CreateProgram("Fall-2027", 13000, 16000, 11000));
    }

    await db.SaveChangesAsync();

    Console.WriteLine("PostgreSQL connected successfully.");
    Console.WriteLine("Database initialized successfully.");
}

static ProgramEntity CreateProgram(string name, long frontendFee, long backendFee, long databaseFee)
{
    return new ProgramEntity
    {
        Name = name,
        Courses =
        [
            new Course { Name = "Frontend", Fee = frontendFee },
            new Course { Name = "Backend", Fee = backendFee },
            new Course { Name = "Database", Fee = databaseFee }
        ]
    };
}

// 12. Start application
Console.WriteLine("--------------------------------------");
Console.WriteLine("STUDENT FEE & DUE LEDGER API");
Console.WriteLine("Backend: http://localhost:8081");
Console.WriteLine("Health:  http://localhost:8081/health");
Console.WriteLine("API:     http://localhost:8081/api");
Console.WriteLine("--------------------------------------");

app.Run();
