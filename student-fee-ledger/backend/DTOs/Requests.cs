namespace StudentLedger.Api.DTOs;
public record CreateBranchRequest(string Name);
public record CreateProgramRequest(string Name,List<CreateCourseRequest> Courses);
public record CreateCourseRequest(string Name,long Fee);
public record UpdateCourseRequest(long Fee);
public record CreateStudentRequest(Guid BranchId,Guid ProgramId,string Name,string Mobile,List<Guid> CourseIds,decimal DiscountPercent);
public record PaymentRequest(long Amount,DateTime? ReceivedAt,Guid? BranchId=null);
public record ReverseRequest(string Reason,Guid? BranchId);
