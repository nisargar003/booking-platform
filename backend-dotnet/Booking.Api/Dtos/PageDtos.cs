using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace Booking.Api.Dtos;

public class PageQuery
{
    [Range(1, int.MaxValue)] public int Page { get; set; } = 1;
    [Range(1, 100)] public int PageSize { get; set; } = 20;
}

public record PageDto<T>(List<T> Items, int Page, int PageSize, int TotalCount, int TotalPages);

public static class Paging
{
    /// <summary>Runs an already ordered query and returns one page of it.</summary>
    public static async Task<PageDto<T>> ToPageAsync<T>(this IQueryable<T> query, PageQuery page)
    {
        var total = await query.CountAsync();
        var totalPages = (total + page.PageSize - 1) / page.PageSize;

        // Checking first also stops a huge page number overflowing the offset.
        List<T> items = page.Page > totalPages
            ? []
            : await query.Skip((page.Page - 1) * page.PageSize).Take(page.PageSize).ToListAsync();

        return new PageDto<T>(items, page.Page, page.PageSize, total, totalPages);
    }
}
